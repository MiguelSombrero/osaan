#!/usr/bin/env node
// Part of `make verify`, selected only when environments/osaan-staging/release.yaml
// changes (the `release` component of verify.mjs): a promotion or a rollback names a
// version tag and one digest per app, and a wrong one would show only in the cluster
// after the merge, or not at all.
//
// The tag is read from the remote with git. Each digest is an anonymous registry
// HEAD, which does not count against Docker Hub's pull limit.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { REGISTRY_FILE, deployedApps } from './apps.mjs';
import { isMainScript } from './lib/main-script.mjs';
import { expandTemplate, parseDocuments } from './memory-budget.mjs';
import { RELEASE_FILE, hubRegistry, parseRelease } from './release.mjs';
import { parseYaml } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const APPSET_FILE = 'argocd/apps/staging-apps-appset.yaml';
const run = promisify(execFile);

// What the Applications name is taken from the ApplicationSet itself.
export function stagingApplicationSet(root = ROOT) {
  return parseDocuments(readFileSync(join(root, APPSET_FILE), 'utf8')).find((d) => d.kind === 'ApplicationSet');
}

// Reads the files of the remote's tag, or gives null when it has no such tag. A CI
// checkout has no tags and no history, and a local tag could differ from the remote's.
export async function filesAtTag(name, { cwd = ROOT, remote = 'origin' } = {}) {
  const git = async (...args) => (await run('git', args, { cwd, maxBuffer: 16 * 1024 ** 2 })).stdout;
  try {
    await git('ls-remote', '--tags', '--exit-code', remote, `refs/tags/${name}`);
  } catch (error) {
    if (error.code === 2) return null;
    throw error;
  }
  await git('fetch', '--quiet', '--no-tags', remote, `refs/tags/${name}`);
  const commit = (await git('rev-parse', 'FETCH_HEAD^{commit}')).trim();
  return async (path) => ((await git('ls-tree', '--name-only', commit, '--', path)) === '' ? null : git('show', `${commit}:${path}`));
}

// The problems of one app's files at the tag, and the repository its image is pulled from.
async function appAtTag({ app, release, appset, read }) {
  const { path, helm } = expandTemplate(appset.spec.template.spec.source, { ...app, ...release });
  const problems = [];
  let repository;
  if ((await read(`${path}/Chart.yaml`)) === null) problems.push(`${RELEASE_FILE}: ${release.version} has no chart at ${path}`);
  for (const file of helm.valueFiles.map((value) => value.replace(/^\//, ''))) {
    const text = await read(file);
    if (text === null) problems.push(`${RELEASE_FILE}: ${release.version} has no ${file}, which staging-${app.name} reads`);
    // As Helm does: a later file wins.
    else repository = parseYaml(text)?.image?.repository ?? repository;
  }
  return { problems, repository };
}

// Every problem, so one run shows all of them. A registry or remote that cannot
// answer throws: unchecked is not good.
export async function releaseProblems({ text, appset, tagFiles, registry }) {
  let release;
  try {
    release = parseRelease(text);
  } catch (error) {
    return [error.message];
  }
  const { version, digests } = release;
  const read = await tagFiles(version);
  if (read === null) return [`${RELEASE_FILE}: ${version} is not a tag of this repository`];
  const inventory = await read(REGISTRY_FILE);
  if (inventory === null) return [`${RELEASE_FILE}: ${version} has no ${REGISTRY_FILE}`];
  const apps = deployedApps(JSON.parse(inventory));

  const problems = [];
  for (const { name } of apps) if (!(name in digests)) problems.push(`${RELEASE_FILE}: ${name} is an app of ${version} but has no digest`);
  for (const name of Object.keys(digests)) if (!apps.some((app) => app.name === name)) problems.push(`${RELEASE_FILE}: ${name} is not an app of ${version}`);

  for (const app of apps) {
    const found = await appAtTag({ app, release, appset, read });
    problems.push(...found.problems);
    const digest = digests[app.name];
    if (digest === undefined) continue;
    if (found.repository === undefined) {
      problems.push(`${RELEASE_FILE}: the values of ${app.name} at ${version} name no image.repository`);
      continue;
    }
    // The release workflow tags every image with its version, so that tag says which digest is the release's.
    const tagged = await registry.digest(found.repository, version);
    if (tagged === null) problems.push(`${RELEASE_FILE}: ${app.name}: ${found.repository}:${version} is not in the registry`);
    else if (tagged !== digest) problems.push(`${RELEASE_FILE}: ${app.name} ${digest} is not the digest of ${found.repository}:${version} (${tagged})`);
  }
  // The chart is one for every app, so it is reported once.
  return [...new Set(problems)];
}

if (isMainScript(import.meta.url)) {
  try {
    const problems = await releaseProblems({
      text: readFileSync(join(ROOT, RELEASE_FILE), 'utf8'),
      appset: stagingApplicationSet(),
      tagFiles: filesAtTag,
      registry: hubRegistry(),
    });
    for (const problem of problems) console.error(problem);
    if (problems.length > 0) process.exit(1);
    console.log('release: the version tag holds what staging reads, and every digest is its version\'s image');
  } catch (error) {
    console.error(`release: could not check ${RELEASE_FILE}: ${error.message}`);
    process.exit(1);
  }
}
