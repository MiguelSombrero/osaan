#!/usr/bin/env node
// What a release is decided by, so the release workflow only acts on it:
//   node scripts/release.mjs plan --user <Docker Hub user> --out <dir> [--commit <sha>] [--dry-run]
// writes release.yaml (the file environments/osaan-staging/ reads) and plan.json
// to <dir>. It reads git, the registry and GitHub, and writes nothing else.
//
// OSAAN_REGISTRY_URL, OSAAN_REGISTRY_AUTH_URL and OSAAN_GITHUB_API_URL point
// the clients elsewhere, which the tests use.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { DEPLOYED_APP_NAMES, REGISTRY_FILE, deployedApps } from './apps.mjs';
import { fetchRef, git, hasCommit, isAncestor } from './lib/git.mjs';
import { writeOutputs } from './lib/github-output.mjs';
import { runMain } from './lib/main-script.mjs';
import { IMAGES_BRANCH, parseImages } from './record-image-tags.mjs';

export const RELEASE_FILE = 'environments/osaan-staging/release.yaml';
const VERSION = /^v(\d{4})\.(\d{2})\.(\d+)$/;
const COMMIT_SHA = /^[0-9a-f]{40}$/;
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const HEADER = `# Written by the release workflow (scripts/release.mjs); a promotion pull request changes it.`;

// The version is the date of the release and N counts that month's releases
// from 0. N follows the newest tag, so it never repeats.
export function nextVersion(tags, now) {
  const released = tags
    .map((name) => name.match(VERSION))
    .filter(Boolean)
    .map(([name, year, month, n]) => ({ name, year, month, n: Number(n) }))
    .sort((a, b) => a.year.localeCompare(b.year) || a.month.localeCompare(b.month) || a.n - b.n);
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const sameMonth = released.filter((release) => release.year === year && release.month === month);
  const n = sameMonth.length === 0 ? 0 : sameMonth[sameMonth.length - 1].n + 1;
  return { version: `v${year}.${month}.${n}`, previous: released.length === 0 ? null : released[released.length - 1].name };
}

// The file environments/osaan-staging/release.yaml, which staging reads and a
// promotion pull request changes: one version, which names the git tag, the
// chart and values at it and the image tags; and one digest per app in apps.json
// at that tag (scripts/check-release.mjs holds it to that).
//   version: v2026.12.0
//   digests:
//     employee-service: sha256:<64 hex digits>
export function renderRelease({ version, digests }, appNames = DEPLOYED_APP_NAMES) {
  if (!VERSION.test(version)) throw new Error(`"${version}" is not a version like v2026.12.0`);
  for (const app of Object.keys(digests)) if (!appNames.includes(app)) throw new Error(`unknown app "${app}"; known: ${appNames.join(', ')}`);
  const lines = appNames.map((app) => {
    if (!DIGEST.test(digests[app] ?? '')) throw new Error(`the digest of ${app} is not sha256:<64 hex digits>: ${digests[app]}`);
    return `  ${app}: ${digests[app]}`;
  });
  return `${[HEADER, `version: ${version}`, 'digests:', ...lines].join('\n')}\n`;
}

// Refuses any other shape, so a hand-edited rollback cannot say anything the
// staging Applications would read differently. Which apps it has to name depends
// on the release, so that is not checked here.
export function parseRelease(text) {
  const lines = text.split('\n').filter((line) => line.trim() !== '' && !line.startsWith('#'));
  const version = lines[0]?.match(/^version: (\S+)$/)?.[1];
  if (!version || !VERSION.test(version)) throw new Error(`${RELEASE_FILE}: expected "version: vYYYY.MM.N" first, found "${lines[0]}"`);
  if (lines[1] !== 'digests:') throw new Error(`${RELEASE_FILE}: expected "digests:" second, found "${lines[1]}"`);
  const digests = {};
  for (const line of lines.slice(2)) {
    const entry = line.match(/^ {2}([a-z][a-z0-9-]*): (\S+)$/);
    if (!entry) throw new Error(`${RELEASE_FILE}: expected '  <app>: sha256:<digest>', found "${line}"`);
    const [, app, digest] = entry;
    if (app in digests) throw new Error(`${RELEASE_FILE}: "${app}" is listed twice`);
    if (!DIGEST.test(digest)) throw new Error(`${RELEASE_FILE}: the digest of ${app} is not sha256:<64 hex digits>: ${digest}`);
    digests[app] = digest;
  }
  return { version, digests };
}

const MANIFEST_TYPES = [
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.v2+json',
].join(', ');
const SBOM_TYPES = ['https://spdx.dev/Document', 'https://cyclonedx.org/bom'];

// Anonymous reads of a public repository: a pull of a manifest does not count
// against Docker Hub's rate limit.
export function hubRegistry({
  fetch: request = fetch,
  registryUrl = process.env.OSAAN_REGISTRY_URL ?? 'https://registry-1.docker.io',
  authUrl = process.env.OSAAN_REGISTRY_AUTH_URL ?? 'https://auth.docker.io/token?service=registry.docker.io',
} = {}) {
  const tokens = new Map();
  async function token(repository) {
    if (!tokens.has(repository)) {
      const response = await request(`${authUrl}${authUrl.includes('?') ? '&' : '?'}scope=repository:${repository}:pull`);
      if (!response.ok) throw new Error(`the registry's token service answered ${response.status} for ${repository}`);
      tokens.set(repository, (await response.json()).token);
    }
    return tokens.get(repository);
  }
  const manifestRequest = async (method, repository, reference) =>
    request(`${registryUrl}/v2/${repository}/manifests/${reference}`, {
      method,
      headers: { accept: MANIFEST_TYPES, authorization: `Bearer ${await token(repository)}` },
    });
  async function manifest(repository, reference) {
    const response = await manifestRequest('GET', repository, reference);
    if (!response.ok) throw new Error(`the registry answered ${response.status} for ${repository}@${reference}`);
    return response.json();
  }
  return {
    async digest(repository, tag) {
      const response = await manifestRequest('HEAD', repository, tag);
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`the registry answered ${response.status} for ${repository}:${tag}`);
      return response.headers.get('docker-content-digest');
    },
    // Whether every platform image of the index carries both, as BuildKit attaches them.
    async attestations(repository, digest) {
      const entries = (await manifest(repository, digest)).manifests ?? [];
      const isAttestation = (entry) => entry.annotations?.['vnd.docker.reference.type'] === 'attestation-manifest';
      const attestedBy = new Map(entries.filter(isAttestation).map((entry) => [entry.annotations['vnd.docker.reference.digest'], entry.digest]));
      const images = entries.filter((entry) => !isAttestation(entry));
      let provenance = images.length > 0;
      let sbom = images.length > 0;
      for (const image of images) {
        const attestation = attestedBy.get(image.digest);
        const types = attestation ? ((await manifest(repository, attestation)).layers ?? []).map((layer) => layer.annotations?.['in-toto.io/predicate-type'] ?? '') : [];
        provenance &&= types.some((type) => type.startsWith('https://slsa.dev/provenance'));
        sbom &&= types.some((type) => SBOM_TYPES.some((sbomType) => type.startsWith(sbomType)));
      }
      return { provenance, sbom };
    },
  };
}

// The newest Build run of a dev commit: a rerun or a dispatch after a failure counts.
export function githubBuilds({
  repository,
  token,
  fetch: request = fetch,
  apiUrl = process.env.OSAAN_GITHUB_API_URL ?? 'https://api.github.com',
}) {
  return async (sha) => {
    const response = await request(`${apiUrl}/repos/${repository}/actions/workflows/build.yml/runs?head_sha=${sha}&branch=dev&per_page=20`, {
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28' },
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for the Build runs of ${sha}`);
    const runs = ((await response.json()).workflow_runs ?? []).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return runs.length === 0 ? null : { status: runs[0].status, conclusion: runs[0].conclusion };
  };
}

// Every commit an app was ever recorded at, newest record first.
function recordedHistory(cwd, tip) {
  const history = {};
  for (const line of git(cwd, ['log', '-p', '-U0', '--format=', tip, '--', 'images.yaml']).split('\n')) {
    const added = line.match(/^\+ {2}([a-z][a-z0-9-]*): "([0-9a-f]{40})"$/);
    if (added) (history[added[1]] ??= []).push(added[2]);
  }
  return history;
}

function requireRef(cwd, remote, ref, missing) {
  const commit = fetchRef(cwd, remote, ref);
  if (commit === null) throw new Error(missing);
  return commit;
}

// The migrations this release changed that staging's database has already applied:
// Flyway refuses to start on them until the database is deleted.
function editedMigrations(cwd, tip, candidate) {
  if (!git(cwd, ['ls-tree', '--name-only', tip, '--', RELEASE_FILE])) return { staging: null, files: [] };
  const staging = parseRelease(git(cwd, ['show', `${tip}:${RELEASE_FILE}`])).version;
  const diff = git(cwd, ['diff', '--no-renames', '--diff-filter=MD', '--name-only', `refs/tags/${staging}`, candidate, '--', ':(glob)**/db/migration/**']);
  return { staging, files: diff.split('\n').filter(Boolean) };
}

function databaseNotice(version, { staging, files }) {
  if (files.length === 0) return '';
  return [
    `**Delete staging's database after the merge:** ${version} edits migrations that ${staging}, which staging runs, has applied.`,
    '',
    ...files.map((file) => `- \`${file}\``),
  ].join('\n');
}

// Throws when a release must not be made. A dry run reports a missing
// attestation instead, because the images built before they were added have none,
// and plans a commit that is released already.
export async function planRelease({ cwd = '.', remote = 'origin', commit, user, now = new Date(), registry, builds, dryRun = false }) {
  const imagesTip = requireRef(cwd, remote, `refs/heads/${IMAGES_BRANCH}`, `${IMAGES_BRANCH} does not exist on ${remote}, so no image is recorded`);
  const devTip = requireRef(cwd, remote, 'refs/heads/dev', `dev does not exist on ${remote}`);
  git(cwd, ['fetch', '--quiet', remote, 'refs/tags/v*:refs/tags/v*']);

  const history = recordedHistory(cwd, imagesTip);
  const present = (sha) => hasCommit(cwd, remote, sha);
  const deployedByCommit = new Map();
  const deployedAt = (sha) => {
    if (!deployedByCommit.has(sha)) {
      const inventory = JSON.parse(git(cwd, ['show', `${sha}:${REGISTRY_FILE}`]));
      deployedByCommit.set(sha, deployedApps(inventory));
    }
    return deployedByCommit.get(sha);
  };

  let candidate = commit;
  if (candidate === undefined) {
    const tags = Object.entries(parseImages(git(cwd, ['show', `${imagesTip}:images.yaml`])));
    for (const sha of new Set(tags.map(([, sha]) => sha))) {
      if (!present(sha)) throw new Error(`${sha} is recorded on ${IMAGES_BRANCH} but is not a commit of this repository`);
    }
    const current = [...new Set(tags.filter(([app, sha]) => deployedAt(sha).some(({ name }) => name === app)).map(([, sha]) => sha))];
    if (current.length === 0) throw new Error(`${IMAGES_BRANCH} records no image of a deployed app`);
    candidate = current.reduce((newest, sha) => {
      if (isAncestor(cwd, newest, sha)) return sha;
      if (isAncestor(cwd, sha, newest)) return newest;
      throw new Error(`${newest} and ${sha} are both recorded and neither is an ancestor of the other`);
    });
  } else {
    if (!COMMIT_SHA.test(candidate)) throw new Error(`--commit needs a full commit SHA, not "${candidate}"`);
    const appsAtTag = Object.keys(history).filter((app) => history[app].includes(candidate));
    if (appsAtTag.length === 0) throw new Error(`${candidate} is not recorded on ${IMAGES_BRANCH}`);
    if (!present(candidate)) throw new Error(`${candidate} is not a commit of this repository`);
    if (!appsAtTag.some((app) => deployedAt(candidate).some(({ name }) => name === app))) {
      throw new Error(`${candidate} is not recorded on ${IMAGES_BRANCH} for a deployed app`);
    }
  }
  if (!isAncestor(cwd, candidate, devTip)) throw new Error(`${candidate} is not on dev`);

  const released = git(cwd, ['tag', '--points-at', candidate]).split('\n').filter((name) => VERSION.test(name));
  const alreadyReleased = `${candidate} is already released as ${released.join(', ')}`;
  // A pull request that changes the workflow runs a dry run, and the newest commit may be released already.
  if (released.length > 0 && !dryRun) throw new Error(alreadyReleased);

  // Staging runs the deployed apps of the tag's apps.json.
  const apps = deployedAt(candidate);
  const appNames = apps.map((app) => app.name);

  // An app that did not change keeps an older tag; the images are those that ran at the candidate.
  const tags = {};
  const problems = [];
  for (const app of appNames) {
    tags[app] = history[app]?.find((sha) => (sha === candidate || (present(sha) && isAncestor(cwd, sha, candidate))));
    if (tags[app] === undefined) problems.push(`no image of ${app} is recorded at or before ${candidate}`);
  }
  if (problems.length > 0) throw new Error(problems.join('\n'));

  const run = await builds(candidate);
  if (run === null) throw new Error(`there is no Build run of ${candidate} on dev`);
  if (run.status !== 'completed' || run.conclusion !== 'success') {
    throw new Error(`the newest Build run of ${candidate} is ${run.status}${run.conclusion ? ` (${run.conclusion})` : ''}, not a success`);
  }

  const { version, previous } = nextVersion(git(cwd, ['tag', '--list', 'v*']).split('\n'), now);
  const images = await Promise.all(
    apps.map(async (app) => {
      const repository = `${user}/${app.image}`;
      const tag = tags[app.name];
      const [digest, versioned] = await Promise.all([registry.digest(repository, tag), registry.digest(repository, version)]);
      return { app: app.name, image: app.image, repository, tag, digest, versioned };
    }),
  );
  const missing = images.filter((image) => image.digest === null);
  if (missing.length > 0) throw new Error(`not in the registry: ${missing.map((image) => `${image.image}:${image.tag}`).join(', ')}`);
  const taken = images.filter((image) => image.versioned !== null && image.versioned !== image.digest);
  if (taken.length > 0) {
    throw new Error(
      `${version} is already an image tag of another digest: ${taken.map((image) => image.app).join(', ')}. A version tag never moves: an earlier attempt to release another commit left it, so release that commit, or delete the tags in the registry.`,
    );
  }

  const warnings = released.length > 0 ? [`${alreadyReleased}, so this dry run plans it again`] : [];
  for (const image of images) {
    const { provenance, sbom } = await registry.attestations(image.repository, image.digest);
    if (!provenance || !sbom) {
      warnings.push(`${image.app} (${image.digest}) lacks ${[provenance ? null : 'provenance', sbom ? null : 'an SBOM'].filter(Boolean).join(' and ')}`);
    }
  }
  if (warnings.length > 0 && !dryRun) {
    throw new Error(`${warnings.join('\n')}\nrun the Build workflow on dev to rebuild every image, then release the commit it records`);
  }

  // The Docker Hub user is a secret, so it stays out of every output.
  const releaseImages = images.map(({ app, image, tag, digest }) => ({ app, image, tag, digest }));
  return {
    version,
    previous,
    commit: candidate,
    images: releaseImages,
    notice: databaseNotice(version, editedMigrations(cwd, devTip, candidate)),
    releaseYaml: renderRelease({ version, digests: Object.fromEntries(releaseImages.map((image) => [image.app, image.digest])) }, appNames),
    warnings,
  };
}

function summary({ version, previous, commit, images, warnings, notice }, dryRun) {
  return [
    `## ${dryRun ? 'Dry run of ' : ''}${version}`,
    '',
    `Candidate \`${commit}\`; the previous release is ${previous ?? 'none'}.`,
    '',
    ...(notice ? [notice, ''] : []),
    '| App | Recorded tag | Digest |',
    '|---|---|---|',
    ...images.map((image) => `| ${image.app} | \`${image.tag.slice(0, 7)}\` | \`${image.digest}\` |`),
    ...(warnings.length === 0 ? [] : ['', 'A release would be refused:', ...warnings.map((warning) => `- ${warning}`)]),
    '',
  ].join('\n');
}

runMain(import.meta.url, 'release', async (argv) => {
  const { values: { user, out, commit, 'dry-run': dryRun = false }, positionals } = parseArgs({
    args: argv,
    options: { user: { type: 'string' }, out: { type: 'string' }, commit: { type: 'string' }, 'dry-run': { type: 'boolean' } },
    allowPositionals: true,
  });
  if (positionals.join() !== 'plan' || !user || !out) {
    throw new Error('usage: release.mjs plan --user <Docker Hub user> --out <dir> [--commit <sha>] [--dry-run]');
  }
  const release = await planRelease({
    user,
    // The workflow passes an empty commit when its input was left out.
    commit: commit || undefined,
    dryRun,
    registry: hubRegistry(),
    builds: githubBuilds({ repository: process.env.GITHUB_REPOSITORY, token: process.env.GITHUB_TOKEN }),
  });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'release.yaml'), release.releaseYaml);
  writeFileSync(join(out, 'plan.json'), `${JSON.stringify({ ...release, releaseYaml: undefined, dryRun }, null, 2)}\n`);
  if (process.env.GITHUB_OUTPUT) {
    writeOutputs({ commit: release.commit, version: release.version, previous: release.previous ?? '', matrix: release.images });
  }
  console.log(summary(release, dryRun));
});
