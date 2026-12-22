// Offline: a bare repository holds releases as tags, and the registry is a stub.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesAtTag, releaseProblems, stagingApplicationSet } from './check-release.mjs';
import { RELEASE_FILE } from './release.mjs';
import { bareRepository, commitTo, git, scratchDirectory } from './test-support/git.mjs';
import { COMPONENTS, selectComponents } from './verify.mjs';

const appset = stagingApplicationSet();
const digestOf = (text) => `sha256:${Buffer.from(text).toString('hex').padEnd(64, '0').slice(0, 64)}`;
const app = (name, defaults = 'node-app') => ({ name, image: `osaan-${name}`, defaults });

// What a release's tag holds for staging to run `apps`.
function releaseFiles(apps, { staging = true, chart = true } = {}) {
  const files = { 'apps.json': JSON.stringify(apps) };
  if (chart) files['charts/osaan-app/Chart.yaml'] = 'apiVersion: v2\nname: osaan-app\nversion: 1.0.0\n';
  for (const { name, image, defaults } of apps) {
    files[`environments/osaan-dev/app-defaults/${defaults}.yaml`] = 'replicas: 1\n';
    files[`environments/osaan-dev/values/${name}.yaml`] = `image:\n  repository: hub/${image}\n`;
    if (staging) files[`environments/osaan-staging/values/${name}.yaml`] = 'replicas: 1\n';
  }
  return files;
}

const OLD = [app('api', 'java-service'), app('web')];
const NEW = [...OLD, app('worker', 'java-service')];
// dev has moved on from every release: it has an app none of them names.
const DEV = [...NEW, app('later')];
const RELEASES = {
  'v2026.12.0': releaseFiles(OLD, { staging: false }),
  'v2026.12.1': releaseFiles(OLD),
  'v2026.12.2': releaseFiles(NEW),
  'v2026.12.3': releaseFiles(OLD, { chart: false }),
};

const digestFor = (name, version) => digestOf(`${name}@${version}`);
// The registry answers a HEAD of `repository:vX` with what that release tagged.
const registry = {
  digest: async (repository, version) => {
    const name = repository.replace('hub/osaan-', '');
    return JSON.parse(RELEASES[version]?.['apps.json'] ?? '[]').some((a) => a.name === name) ? digestFor(name, version) : null;
  },
};

const releaseText = (version, apps = JSON.parse(RELEASES[version]['apps.json']).map((a) => a.name), digests = {}) =>
  `version: ${version}\ndigests:\n${apps.map((name) => `  ${name}: ${digests[name] ?? digestFor(name, version)}\n`).join('')}`;

const scratch = scratchDirectory('check-release');
const origin = bareRepository(scratch.path('origin'));
const commits = commitTo(origin, 'dev', [...Object.values(RELEASES), releaseFiles(DEV)].map((files) => ({ files, only: true })), { parent: null });
Object.keys(RELEASES).forEach((version, i) => {
  // Annotated or not, a tag resolves to its commit.
  git(origin, 'tag', ...(version === 'v2026.12.2' ? ['-a', '-m', version] : []), version, commits[i]);
});
// As a CI checkout: one commit and no tags.
const clone = scratch.path('shallow');
git('.', 'clone', '--quiet', '--depth=1', '--no-tags', `file://${origin}`, clone);

const check = (text, overrides = {}) =>
  releaseProblems({ text, appset, tagFiles: (version) => filesAtTag(version, { cwd: clone }), registry, ...overrides });

test('a promotion that names the tag\'s apps and images passes, whatever dev lists', async () => {
  assert.deepEqual(await check(releaseText('v2026.12.2')), []);
});

test('a rollback to a release with fewer apps than dev passes', async () => {
  assert.deepEqual(await check(releaseText('v2026.12.1')), []);
});

test('a digest of another release is refused, naming the app and version', async () => {
  const problems = await check(releaseText('v2026.12.2', undefined, { web: digestFor('web', 'v2026.12.1') }));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /web.*v2026\.12\.2/);
  assert.ok(problems[0].includes(digestFor('web', 'v2026.12.1')));
});

test('an app of the tag without a digest and a digest of an app the tag lacks are each refused', async () => {
  const problems = await check(releaseText('v2026.12.2', ['api', 'worker', 'later']));
  assert.equal(problems.length, 2);
  assert.match(problems[0], /web.*v2026\.12\.2.*no digest/);
  assert.match(problems[1], /later is not an app of v2026\.12\.2/);
});

test('a tag without staging\'s values is refused, naming each app\'s missing file', async () => {
  const problems = await check(releaseText('v2026.12.0'));
  assert.deepEqual(problems, OLD.map(({ name }) => `${RELEASE_FILE}: v2026.12.0 has no environments/osaan-staging/values/${name}.yaml, which staging-${name} reads`));
});

test('a tag without the chart is refused', async () => {
  const problems = await check(releaseText('v2026.12.3'));
  assert.deepEqual(problems, [`${RELEASE_FILE}: v2026.12.3 has no chart at charts/osaan-app`]);
});

test('a version that is not a tag, or a file the Applications could not read, is refused', async () => {
  assert.deepEqual(await check(releaseText('v2026.12.9', ['api'])), [`${RELEASE_FILE}: v2026.12.9 is not a tag of this repository`]);
  const problems = await check(releaseText('v2026.12.2').replace(/^version: .*$/m, 'version: latest'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /expected "version: vYYYY\.MM\.N"/);
});

test('a version tag that is not in the registry is refused, and every problem is reported in one run', async () => {
  const problems = await check(releaseText('v2026.12.2', ['api', 'web']), { registry: { digest: async () => null } });
  assert.equal(problems.length, 3);
  assert.match(problems.join('\n'), /api.*hub\/osaan-api:v2026\.12\.2 is not in the registry/);
});

test('a registry or a remote that cannot answer fails the check instead of passing it', async () => {
  const failing = { digest: async () => { throw new Error('the registry answered 500'); } };
  await assert.rejects(check(releaseText('v2026.12.2'), { registry: failing }), /500/);
  await assert.rejects(filesAtTag('v2026.12.2', { cwd: clone, remote: scratch.path('nowhere') }));
});

test('only a change to release.yaml selects the check', () => {
  const step = COMPONENTS.find((c) => c.name === 'release')?.steps.flatMap((s) => s.args ?? []);
  assert.ok(step?.includes('scripts/check-release.mjs'), 'a release component runs the check');
  assert.ok(selectComponents([RELEASE_FILE]).includes('release'));
  for (const file of ['README.md', 'scripts/release.mjs', 'environments/osaan-staging/values/osaan-ui.yaml', 'microservices/employee-service/pom.xml']) {
    assert.ok(!selectComponents([file]).includes('release'), `${file} does not select the release check`);
  }
  assert.deepEqual(selectComponents([]), []);
});
