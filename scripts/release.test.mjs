// Runs against bare repositories, a fake registry and a fake GitHub: no network, never origin.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APPS, DEPLOYED_APP_NAMES as APP_NAMES } from './apps.mjs';
import { IMAGES_BRANCH, recordImageTags, withTags } from './record-image-tags.mjs';
import { parseYaml } from './test-support/read-yaml.mjs';
import { nextVersion, parseRelease, planRelease, renderRelease } from './release.mjs';

const SCRIPT = fileURLToPath(new URL('./release.mjs', import.meta.url));
const USER = 'osaanhub';
const NOW = new Date('2026-12-10T10:00:00Z');
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const digestOf = (text) => `sha256:${createHash('sha256').update(text).digest('hex')}`;
const repoOf = (app) => `${USER}/${APPS.find((a) => a.name === app).image}`;

let scratch;
let counter = 0;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'release-'));
});
after(() => rmSync(scratch, { recursive: true, force: true }));

function clone(remote) {
  const dir = join(scratch, `clone-${++counter}`);
  git(scratch, 'clone', '--quiet', remote, dir);
  git(dir, 'config', 'user.name', 'tester');
  git(dir, 'config', 'user.email', 'tester@example.com');
  return dir;
}

// dev with `count` commits, and osaan-dev-images seeded with every app at the first of them.
function origin(count = 4) {
  const remote = join(scratch, `origin-${++counter}`);
  git(scratch, 'init', '--quiet', '--bare', '--initial-branch=dev', remote);
  const work = clone(remote);
  const commits = [];
  writeFileSync(join(work, 'apps.json'), JSON.stringify(APPS));
  git(work, 'add', 'apps.json');
  for (let i = 0; i < count; i++) {
    git(work, 'commit', '--quiet', '--allow-empty', '-m', `change ${i}`);
    commits.push(git(work, 'rev-parse', 'HEAD'));
  }
  git(work, 'push', '--quiet', 'origin', 'dev');
  git(work, 'checkout', '--quiet', '--orphan', IMAGES_BRANCH);
  writeFileSync(join(work, 'images.yaml'), withTags('', Object.fromEntries(APP_NAMES.map((app) => [app, commits[0]]))));
  git(work, 'add', 'images.yaml');
  git(work, 'commit', '--quiet', '-m', 'Seed the image tags');
  git(work, 'push', '--quiet', 'origin', IMAGES_BRANCH);
  return { remote, commits };
}

const record = (remote, tags) => recordImageTags({ cwd: clone(remote), tags });
const tag = (remote, name, commit) => git(remote, 'tag', name, commit);

// Every recorded tag is in the registry, with its attestations, unless the test removes it.
function registryFor(remote, { missing = [], unattested = [], extra = {} } = {}) {
  const known = { ...extra };
  const commits = git(remote, 'rev-list', 'dev').split('\n');
  for (const app of APP_NAMES) for (const commit of commits) known[`${repoOf(app)}:${commit}`] = digestOf(`${app}@${commit}`);
  for (const app of missing) for (const commit of commits) delete known[`${repoOf(app)}:${commit}`];
  return {
    digest: async (repository, name) => known[`${repository}:${name}`] ?? null,
    attestations: async (repository, digest) => {
      const app = APPS.find((a) => repository === `${USER}/${a.image}`).name;
      return unattested.includes(app) ? { provenance: true, sbom: false } : { provenance: true, sbom: true };
    },
  };
}

const succeeded = async () => ({ status: 'completed', conclusion: 'success' });
const plan = (remote, options = {}) =>
  planRelease({ cwd: clone(remote), user: USER, now: NOW, registry: registryFor(remote), builds: succeeded, ...options });

test('the candidate is the newest recorded commit, and each app gets the digest of its own recorded tag', async () => {
  const { remote, commits } = origin();
  record(remote, { 'employee-service': commits[1] });
  record(remote, { 'osaan-ui': commits[2] });
  const release = await plan(remote);
  assert.equal(release.commit, commits[2]);
  assert.equal(release.version, 'v2026.12.0');
  assert.deepEqual(
    Object.fromEntries(release.images.map((image) => [image.app, image.digest])),
    Object.fromEntries(APP_NAMES.map((app) => [app, digestOf(`${app}@${{ 'employee-service': commits[1], 'osaan-ui': commits[2] }[app] ?? commits[0]}`)])),
  );
  assert.deepEqual(parseRelease(release.releaseYaml), { version: 'v2026.12.0', digests: Object.fromEntries(release.images.map((image) => [image.app, image.digest])) });
});

test('a build-only service tag neither selects a release commit nor adds a digest', async () => {
  const { remote, commits } = origin();
  const work = clone(remote);
  const project = APPS.find((app) => app.name === 'project-service');
  const inventory = APPS.map((app) => app === project ? { ...app, buildOnly: true } : app);
  writeFileSync(join(work, 'apps.json'), JSON.stringify(inventory));
  git(work, 'commit', '--quiet', '--allow-empty', '-am', 'Set up build-only inventory');
  const deployed = git(work, 'rev-parse', 'HEAD');
  git(work, 'commit', '--quiet', '--allow-empty', '-m', 'Change only project-service');
  const buildOnly = git(work, 'rev-parse', 'HEAD');
  git(work, 'push', '--quiet', 'origin', 'dev');
  record(remote, { 'employee-service': deployed, 'project-service': buildOnly });

  const release = await plan(remote);
  assert.notEqual(deployed, commits[0]);
  assert.equal(release.commit, deployed);
  assert.deepEqual(Object.keys(parseRelease(release.releaseYaml).digests), APP_NAMES.filter((app) => app !== 'project-service'));
  await assert.rejects(plan(remote, { commit: buildOnly }), /not recorded .* for a deployed app/);
});

test('naming an older recorded commit releases the images that were current then, not the newest ones', async () => {
  const { remote, commits } = origin();
  record(remote, { 'employee-service': commits[1] });
  record(remote, { 'osaan-ui': commits[2] });
  record(remote, { 'employee-service': commits[3] });
  const release = await plan(remote, { commit: commits[2] });
  const byApp = Object.fromEntries(release.images.map((image) => [image.app, image]));
  assert.equal(release.commit, commits[2]);
  assert.equal(byApp['employee-service'].tag, commits[1]);
  assert.equal(byApp['osaan-ui'].tag, commits[2]);
  assert.equal(byApp['skill-catalog-service'].tag, commits[0]);
});

test('a commit that was never recorded is refused', async () => {
  const { remote, commits } = origin();
  record(remote, { 'osaan-ui': commits[1] });
  await assert.rejects(plan(remote, { commit: commits[3] }), /not recorded/);
  await assert.rejects(plan(remote, { commit: 'main' }), /full commit SHA/);
});

test('the version counts the releases of the month and starts again in a new month', () => {
  const december = new Date('2026-12-31T23:59:59Z');
  assert.deepEqual(nextVersion([], december), { version: 'v2026.12.0', previous: null });
  assert.deepEqual(nextVersion(['v2026.12.0', 'v2026.12.1'], december), { version: 'v2026.12.2', previous: 'v2026.12.1' });
  assert.deepEqual(nextVersion(['v2026.12.9', 'v2026.12.10', 'v2026.12.2'], december), { version: 'v2026.12.11', previous: 'v2026.12.10' });
  assert.deepEqual(nextVersion(['v2026.12.3', 'v2026.11.7'], new Date('2027-01-01T00:00:00Z')), { version: 'v2027.01.0', previous: 'v2026.12.3' });
  assert.deepEqual(nextVersion(['v2026.12.3', 'not-a-version', 'v1'], december), { version: 'v2026.12.4', previous: 'v2026.12.3' });
});

test('the next version follows the tags of the repository', async () => {
  const { remote, commits } = origin();
  record(remote, { 'osaan-ui': commits[1] });
  tag(remote, 'v2026.11.4', commits[0]);
  assert.equal((await plan(remote)).version, 'v2026.12.0');
  tag(remote, 'v2026.12.0', commits[0]);
  const release = await plan(remote);
  assert.equal(release.version, 'v2026.12.1');
  assert.equal(release.previous, 'v2026.12.0');
});

test('a commit whose Build did not succeed is refused, and so is one with no Build run', async () => {
  const { remote, commits } = origin();
  record(remote, { 'osaan-ui': commits[1] });
  for (const run of [{ status: 'completed', conclusion: 'failure' }, { status: 'in_progress', conclusion: null }, { status: 'completed', conclusion: 'cancelled' }]) {
    await assert.rejects(plan(remote, { builds: async () => run }), /Build/);
  }
  await assert.rejects(plan(remote, { builds: async () => null }), /no Build run/);
});

test('Build is asked about the candidate, not about the commits of the older tags', async () => {
  const { remote, commits } = origin();
  record(remote, { 'osaan-ui': commits[2] });
  const asked = [];
  await plan(remote, { builds: async (sha) => (asked.push(sha), { status: 'completed', conclusion: 'success' }) });
  assert.deepEqual(asked, [commits[2]]);
});

test('a recorded tag that is not in the registry is refused, naming every such app', async () => {
  const { remote, commits } = origin();
  record(remote, { 'osaan-ui': commits[1] });
  await assert.rejects(
    plan(remote, { registry: registryFor(remote, { missing: ['osaan-ui', 'employee-service'] }) }),
    (err) => /osaan-ui/.test(err.message) && /employee-service/.test(err.message) && !/skill-catalog-service/.test(err.message),
  );
});

test('a version whose image tag already names another digest is refused, and the same digest is a resume', async () => {
  const { remote, commits } = origin();
  record(remote, { 'osaan-ui': commits[1] });
  const other = registryFor(remote, { extra: { [`${repoOf('osaan-ui')}:v2026.12.0`]: digestOf('somewhere else') } });
  await assert.rejects(plan(remote, { registry: other }), /v2026\.12\.0.*osaan-ui|osaan-ui.*v2026\.12\.0/);
  const same = registryFor(remote, { extra: { [`${repoOf('osaan-ui')}:v2026.12.0`]: digestOf(`osaan-ui@${commits[1]}`) } });
  assert.equal((await plan(remote, { registry: same })).version, 'v2026.12.0');
});

test('a commit that already carries a version is refused', async () => {
  const { remote, commits } = origin();
  record(remote, { 'osaan-ui': commits[1] });
  tag(remote, 'v2026.12.0', commits[1]);
  await assert.rejects(plan(remote), /already released as v2026\.12\.0/);
});

test('a dry run plans a commit that is released already, saying so', async () => {
  const { remote, commits } = origin();
  record(remote, { 'osaan-ui': commits[1] });
  tag(remote, 'v2026.12.0', commits[1]);
  const release = await plan(remote, { dryRun: true });
  assert.equal(release.version, 'v2026.12.1');
  assert.match(release.warnings.join('\n'), /already released as v2026\.12\.0/);
});

test('an image without provenance and an SBOM is refused, and only a dry run lets it through, saying so', async () => {
  const { remote, commits } = origin();
  record(remote, { 'osaan-ui': commits[1] });
  const registry = registryFor(remote, { unattested: ['osaan-ui', 'osaan-admin-ui'] });
  await assert.rejects(plan(remote, { registry }), (err) => /osaan-ui/.test(err.message) && /osaan-admin-ui/.test(err.message) && /SBOM/.test(err.message));
  const release = await plan(remote, { registry, dryRun: true });
  assert.equal(release.warnings.length, 2);
  assert.match(release.warnings.join('\n'), /osaan-admin-ui/);
});

test('a dry run still refuses what a release refuses', async () => {
  const { remote, commits } = origin();
  record(remote, { 'osaan-ui': commits[1] });
  await assert.rejects(plan(remote, { dryRun: true, builds: async () => ({ status: 'completed', conclusion: 'failure' }) }), /Build/);
  await assert.rejects(plan(remote, { dryRun: true, registry: registryFor(remote, { missing: ['osaan-ui'] }) }), /osaan-ui/);
});

// The promotion check holds release.yaml to the tag's apps.json, so the plan must write those apps.
test("a release lists the apps of the candidate's apps.json, not the checkout's", async () => {
  const { remote, commits } = origin();
  const work = clone(remote);
  writeFileSync(join(work, 'apps.json'), JSON.stringify(APPS.slice(1)));
  git(work, 'commit', '--quiet', '-am', 'Remove an app');
  git(work, 'push', '--quiet', 'origin', 'dev');
  const release = await plan(remote, { commit: commits[0] });
  assert.deepEqual(Object.keys(parseRelease(release.releaseYaml).digests), APP_NAMES);

  const without = git(work, 'rev-parse', 'HEAD');
  record(remote, { 'osaan-ui': without });
  const later = await plan(remote, { commit: without });
  assert.deepEqual(Object.keys(parseRelease(later.releaseYaml).digests), APP_NAMES.slice(1));
  assert.deepEqual(later.images.map((image) => image.app), APP_NAMES.slice(1));
});

test('there is nothing to release while osaan-dev-images does not exist', async () => {
  const remote = join(scratch, `origin-${++counter}`);
  git(scratch, 'init', '--quiet', '--bare', '--initial-branch=dev', remote);
  const work = clone(remote);
  git(work, 'commit', '--quiet', '--allow-empty', '-m', 'dev');
  git(work, 'push', '--quiet', 'origin', 'dev');
  await assert.rejects(planRelease({ cwd: clone(remote), user: USER, now: NOW, registry: {}, builds: succeeded }), /osaan-dev-images/);
});

test('release.yaml is one version and one digest per app, in the registry order, in one shape only', () => {
  const digests = Object.fromEntries(APP_NAMES.map((app) => [app, digestOf(app)]));
  const text = renderRelease({ version: 'v2026.12.0', digests });
  assert.match(text, /^# .*\nversion: v2026\.12\.0\ndigests:\n {2}employee-service: sha256:[0-9a-f]{64}\n/);
  assert.deepEqual(parseRelease(text), { version: 'v2026.12.0', digests });
  const bad = (change) => assert.throws(() => parseRelease(change(text)));
  bad((t) => t.replace('v2026.12.0', 'latest'));
  bad((t) => t.replace(/sha256:[0-9a-f]{64}/, 'sha256:abc'));
  bad((t) => `${t}  osaan-ui: ${digestOf('x')}\n`);
  bad((t) => t.replace('digests:', 'images:'));
  assert.throws(() => renderRelease({ version: 'v2026.12.0', digests: { ...digests, nope: digestOf('x') } }), /unknown app/);
});

// The command, with the registry and GitHub faked over HTTP.
function fakeServer({ remote, buildConclusion = 'success', attested = true }) {
  const commits = git(remote, 'rev-list', 'dev').split('\n');
  const platform = (app, commit, arch) => digestOf(`${app}@${commit}@${arch}`);
  const index = (app, commit) => ({
    manifests: ['amd64', 'arm64'].flatMap((arch) => [
      { digest: platform(app, commit, arch), platform: { os: 'linux', architecture: arch } },
      ...(attested
        ? [{ digest: digestOf(`${platform(app, commit, arch)}.att`), platform: { os: 'unknown', architecture: 'unknown' }, annotations: { 'vnd.docker.reference.type': 'attestation-manifest', 'vnd.docker.reference.digest': platform(app, commit, arch) } }]
        : []),
    ]),
  });
  const requests = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    requests.push(`${req.method} ${url.pathname}${url.search}`);
    const json = (body, headers = {}) => {
      res.writeHead(200, { 'content-type': 'application/json', ...headers });
      res.end(req.method === 'HEAD' ? '' : JSON.stringify(body));
    };
    if (url.pathname === '/token') return json({ token: 'anonymous' });
    if (url.pathname === '/repos/o/r/actions/workflows/build.yml/runs') {
      const known = commits.includes(url.searchParams.get('head_sha'));
      return json({ workflow_runs: known ? [{ status: 'completed', conclusion: buildConclusion, created_at: '2026-12-10T00:00:00Z' }] : [] });
    }
    const manifest = url.pathname.match(/^\/v2\/(.+)\/manifests\/(.+)$/);
    if (manifest) {
      const [, repository, reference] = manifest;
      if (req.headers.authorization !== 'Bearer anonymous') {
        res.writeHead(401);
        return res.end();
      }
      const app = APPS.find((a) => repository === `${USER}/${a.image}`);
      const found = commits.find((commit) => reference === commit);
      if (app && found) return json(index(app.name, found), { 'docker-content-digest': digestOf(`${app.name}@${found}`) });
      for (const a of APPS) {
        for (const commit of commits) {
          if (repository !== `${USER}/${a.image}` || reference !== digestOf(`${a.name}@${commit}`)) continue;
          return json(index(a.name, commit));
        }
        for (const commit of commits) for (const arch of ['amd64', 'arm64']) {
          if (repository === `${USER}/${a.image}` && reference === digestOf(`${platform(a.name, commit, arch)}.att`)) {
            return json({ layers: [{ annotations: { 'in-toto.io/predicate-type': 'https://slsa.dev/provenance/v1' } }, { annotations: { 'in-toto.io/predicate-type': 'https://spdx.dev/Document' } }] });
          }
        }
      }
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, requests, base: `http://127.0.0.1:${server.address().port}` })));
}

function run(args, env, cwd) {
  return new Promise((resolve) => {
    const child = spawn('node', [SCRIPT, ...args], { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

test('the command resolves digests over HTTP and writes release.yaml, the plan and the step outputs', async () => {
  const { remote, commits } = origin();
  record(remote, { 'osaan-ui': commits[1] });
  const { server, requests, base } = await fakeServer({ remote });
  try {
    const out = join(scratch, `out-${++counter}`);
    const outputs = join(scratch, `outputs-${counter}`);
    const result = await run(['plan', '--user', USER, '--out', out, '--dry-run'], {
      GITHUB_REPOSITORY: 'o/r',
      GITHUB_TOKEN: 'token',
      GITHUB_OUTPUT: outputs,
      OSAAN_REGISTRY_URL: base,
      OSAAN_REGISTRY_AUTH_URL: `${base}/token`,
      OSAAN_GITHUB_API_URL: base,
    }, clone(remote));
    assert.equal(result.status, 0, result.stderr);
    const release = parseRelease(readFileSync(join(out, 'release.yaml'), 'utf8'));
    assert.match(release.version, /^v\d{4}\.\d{2}\.0$/);
    assert.equal(release.digests['osaan-ui'], digestOf(`osaan-ui@${commits[1]}`));
    const planned = JSON.parse(readFileSync(join(out, 'plan.json'), 'utf8'));
    assert.equal(planned.commit, commits[1]);
    assert.equal(planned.images.length, APP_NAMES.length);
    const lines = readFileSync(outputs, 'utf8');
    assert.match(lines, new RegExp(`^commit=${commits[1]}$`, 'm'));
    assert.match(lines, /^version=v\d{4}\.\d{2}\.0$/m);
    assert.deepEqual(JSON.parse(lines.match(/^matrix=(.*)$/m)[1]).map((image) => image.app), APP_NAMES);
    assert.ok(requests.every((line) => !line.startsWith('PUT') && !line.startsWith('POST') && !line.startsWith('DELETE')), 'only reads');
  } finally {
    server.close();
  }
});

test('the command exits non-zero and writes no release.yaml when the Build failed or an image is not attested', async () => {
  const { remote, commits } = origin();
  record(remote, { 'osaan-ui': commits[1] });
  for (const options of [{ buildConclusion: 'failure' }, { attested: false }]) {
    const { server, base } = await fakeServer({ remote, ...options });
    try {
      const out = join(scratch, `out-${++counter}`);
      const result = await run(['plan', '--user', USER, '--out', out], {
        GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 'token', OSAAN_REGISTRY_URL: base, OSAAN_REGISTRY_AUTH_URL: `${base}/token`, OSAAN_GITHUB_API_URL: base,
      }, clone(remote));
      assert.notEqual(result.status, 0, JSON.stringify(options));
      assert.ok(!existsSync(join(out, 'release.yaml')));
    } finally {
      server.close();
    }
  }
});

// A pull request runs the plan and the scan; a missed condition would release on every PR.
const workflows = (file) => parseYaml(readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), 'utf8'));

test('on a pull request nothing is published or promoted, and only a dispatch can', () => {
  const { jobs } = workflows('release.yml');
  assert.match(jobs.publish.if, /workflow_dispatch/);
  assert.ok(jobs.promote.needs.includes('publish'));
  assert.equal(jobs.publish.environment, 'release');
  assert.match(jobs.plan.if, /refs\/heads\/dev/);
});

test('the workflow starts Verify and CodeQL on the promotion branch, which both accept', () => {
  const release = readFileSync(new URL('../.github/workflows/release.yml', import.meta.url), 'utf8');
  const dispatched = [...release.matchAll(/gh workflow run (\S+)/g)].map((match) => match[1]);
  assert.deepEqual(dispatched, ['verify.yml', 'codeql.yml']);
  for (const file of dispatched) {
    const workflow = workflows(file);
    // YAML 1.1 reads the key `on` as true.
    assert.ok('workflow_dispatch' in (workflow.on ?? workflow.true), `${file} must have a workflow_dispatch trigger`);
  }
});

// The step runs under `bash -e`, where a failed `cosign sign` must reach the retry and not end the step.
function sign({ failing = '', failures = 0, verified = [] } = {}) {
  const dir = mkdtempSync(join(scratch, 'sign-'));
  mkdirSync(join(dir, 'bin'));
  mkdirSync(join(dir, 'plan'));
  writeFileSync(join(dir, 'plan/images.txt'), 'osaan-ui sha256:aaa\nosaan-employee-service sha256:bbb\n');
  // `cosign verify` succeeds for the references in VERIFIED and is not logged; it fails `cosign sign`
  // of the reference in FAILING its first FAILURES times.
  writeFileSync(join(dir, 'bin/cosign'), `#!/bin/sh
if [ "$1" = verify ]; then
  for ref; do :; done
  case " $VERIFIED " in *" $ref "*) exit 0 ;; esac
  exit 1
fi
echo "cosign $*" >> "$LOG"
[ "$3" = "$FAILING" ] || exit 0
n=$(cat count 2>/dev/null || echo 0); echo $((n + 1)) > count
[ "$n" -ge "$FAILURES" ]
`, { mode: 0o755 });
  writeFileSync(join(dir, 'bin/sleep'), '#!/bin/sh\necho "sleep $*" >> "$LOG"\n', { mode: 0o755 });
  // Actions fills in the identity expression before bash sees it.
  const step = workflows('release.yml').jobs.publish.steps.find((s) => s.name === 'Sign every image').run
    .replaceAll('${{ github.server_url }}/${{ github.workflow_ref }}', 'https://example.test/workflow');
  const log = join(dir, 'log');
  writeFileSync(log, '');
  const env = {
    ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, LOG: log, DOCKERHUB_USERNAME: USER,
    FAILING: failing, FAILURES: String(failures), VERIFIED: verified.map((ref) => `${USER}/${ref}`).join(' '),
  };
  const { status, stdout } = spawnSync('bash', ['-e', '-c', step], { cwd: dir, env, encoding: 'utf8' });
  return { status, stdout, calls: readFileSync(log, 'utf8').split('\n').filter(Boolean) };
}

const signOf = (ref) => `cosign sign --yes ${USER}/${ref}`;

test('the release signs each image that does not verify once, and reads nothing back after a sign', () => {
  const { status, calls } = sign();
  assert.equal(status, 0);
  assert.deepEqual(calls, [signOf('osaan-ui@sha256:aaa'), signOf('osaan-employee-service@sha256:bbb')]);
});

test('a rerun signs only the images that do not verify yet', () => {
  const { status, calls } = sign({ verified: ['osaan-ui@sha256:aaa'] });
  assert.equal(status, 0);
  assert.deepEqual(calls, [signOf('osaan-employee-service@sha256:bbb')]);
  assert.deepEqual(sign({ verified: ['osaan-ui@sha256:aaa', 'osaan-employee-service@sha256:bbb'] }).calls, []);
});

test('a failed signing is tried again, 15 s apart, up to four times', () => {
  const failing = `${USER}/osaan-employee-service@sha256:bbb`;
  const retried = sign({ failing, failures: 3 });
  assert.equal(retried.status, 0);
  assert.deepEqual(retried.calls.slice(1), [
    signOf('osaan-employee-service@sha256:bbb'), 'sleep 15',
    signOf('osaan-employee-service@sha256:bbb'), 'sleep 15',
    signOf('osaan-employee-service@sha256:bbb'), 'sleep 15',
    signOf('osaan-employee-service@sha256:bbb'),
  ]);

  const failed = sign({ failing, failures: 4 });
  assert.equal(failed.status, 1);
  assert.equal(failed.calls.filter((call) => call.startsWith('cosign')).length, 5);
  assert.equal(failed.calls.at(-1), signOf('osaan-employee-service@sha256:bbb'), 'no sleep after the last attempt');
  assert.match(failed.stdout, /Could not sign osaan-employee-service@sha256:bbb in 4 attempts/);
});
