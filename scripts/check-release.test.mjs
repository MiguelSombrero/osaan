// Offline: git runs against a bare repository and the registry is a stub.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APP_NAMES } from './apps.mjs';
import { releaseProblems, releaseRepositories, remoteTagExists } from './check-release.mjs';
import { RELEASE_FILE, parseRelease } from './release.mjs';
import { COMPONENTS, selectComponents } from './verify.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const real = readFileSync(join(ROOT, RELEASE_FILE), 'utf8');
const { version, digests } = parseRelease(real);
const repositories = releaseRepositories();

// A registry that holds `repository@digest` for each pair it is given, as Docker Hub answers a HEAD.
const registryHolding = (held) => ({
  digest: async (repository, reference) => (held.includes(`${repository}@${reference}`) ? reference : null),
});
const everything = APP_NAMES.map((app) => `${repositories[app]}@${digests[app]}`);
const tagged = (...names) => async (name) => names.includes(name);

test('the real release.yaml passes when its tag and every digest exist', async () => {
  assert.deepEqual(await releaseProblems({ text: real, repositories, tagExists: tagged(version), registry: registryHolding(everything) }), []);
});

test('a version tag that is not in the repository is refused, by name', async () => {
  const problems = await releaseProblems({ text: real, repositories, tagExists: tagged('v2000.01.0'), registry: registryHolding(everything) });
  assert.equal(problems.length, 1);
  assert.match(problems[0], new RegExp(`${version}.*not a tag`));
});

test('a digest that is not in the registry is refused, naming its app', async () => {
  const [missing, ...rest] = APP_NAMES;
  const held = everything.filter((entry) => !entry.startsWith(`${repositories[missing]}@`));
  const problems = await releaseProblems({ text: real, repositories, tagExists: tagged(version), registry: registryHolding(held) });
  assert.equal(problems.length, 1);
  assert.match(problems[0], new RegExp(`${missing}.*${digests[missing]}`));
  assert.ok(rest.length > 0);
});

test('every missing digest and the missing tag are reported together', async () => {
  const problems = await releaseProblems({ text: real, repositories, tagExists: tagged(), registry: registryHolding([]) });
  assert.equal(problems.length, 1 + APP_NAMES.length);
});

test('a file the staging Applications could not read is refused with the parser\'s reason', async () => {
  const problems = await releaseProblems({ text: real.replace(/^version: .*$/m, 'version: latest'), repositories, tagExists: tagged(version), registry: registryHolding(everything) });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /expected "version: vYYYY\.MM\.N"/);
});

test('a registry that cannot answer fails the check instead of passing it', async () => {
  const registry = { digest: async () => { throw new Error('the registry answered 500'); } };
  await assert.rejects(releaseProblems({ text: real, repositories, tagExists: tagged(version), registry }), /500/);
});

test('a release is checked against the repository named in the values staging reads', () => {
  assert.deepEqual(Object.keys(repositories).sort(), [...APP_NAMES].sort());
  for (const repository of Object.values(repositories)) assert.match(repository, /^[a-z0-9-]+\/[a-z0-9-]+$/);
});

let scratch;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'check-release-'));
  const git = (...args) => execFileSync('git', args, { cwd: scratch, stdio: 'ignore' });
  git('init', '--quiet', '--bare', '--initial-branch=dev', 'origin.git');
  const work = join(scratch, 'work');
  execFileSync('git', ['clone', '--quiet', join(scratch, 'origin.git'), work], { stdio: 'ignore' });
  const inWork = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: work, stdio: 'ignore' });
  inWork('commit', '--quiet', '--allow-empty', '-m', 'one');
  inWork('tag', 'v2026.12.1');
  inWork('push', '--quiet', 'origin', 'dev', 'v2026.12.1');
});
after(() => rmSync(scratch, { recursive: true, force: true }));

test('a tag exists when the remote has it, even if the clone fetched none', async () => {
  const clone = join(scratch, 'shallow');
  execFileSync('git', ['clone', '--quiet', '--no-tags', join(scratch, 'origin.git'), clone], { stdio: 'ignore' });
  assert.equal(await remoteTagExists('v2026.12.1', { cwd: clone }), true);
  assert.equal(await remoteTagExists('v2026.12.9', { cwd: clone }), false);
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
