// The step that records which commit an image was built from: CI commits the
// tag to images.yaml on the osaan-dev-images branch, which holds nothing else,
// and ArgoCD reads it from there. Run against bare repositories, so it is
// tested without CI or GitHub.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { IMAGE_APPS, IMAGES_BRANCH, parseImages, recordImageTags, withTags } from './record-image-tags.mjs';

const exec = promisify(execFile);
const SCRIPT = fileURLToPath(new URL('./record-image-tags.mjs', import.meta.url));
const sha = (n) => String(n).repeat(40).slice(0, 40);
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

// The seeded file the PO commits to the branch: every app at some commit.
const seeded = (tag = sha(1)) => withTags('', Object.fromEntries(IMAGE_APPS.map((app) => [app, tag])));

let scratch;
let counter = 0;

before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'record-image-tags-'));
});
after(() => rmSync(scratch, { recursive: true, force: true }));

// A bare "GitHub" holding dev, plus the osaan-dev-images branch when seeded.
function origin({ seed = seeded() } = {}) {
  const dir = join(scratch, `origin-${++counter}`);
  git(scratch, 'init', '--quiet', '--bare', '--initial-branch=dev', dir);
  const work = clone(dir);
  git(work, 'commit', '--quiet', '--allow-empty', '-m', 'dev');
  git(work, 'push', '--quiet', 'origin', 'dev');
  if (seed !== null) {
    git(work, 'checkout', '--quiet', '--orphan', IMAGES_BRANCH);
    writeFileSync(join(work, 'images.yaml'), seed);
    git(work, 'add', 'images.yaml');
    git(work, 'commit', '--quiet', '-m', 'Seed the image tags');
    git(work, 'push', '--quiet', 'origin', IMAGES_BRANCH);
  }
  return dir;
}

// A checkout of dev, which is what the CI job has.
function clone(remote) {
  const dir = join(scratch, `clone-${++counter}`);
  git(scratch, 'clone', '--quiet', remote, dir);
  git(dir, 'config', 'user.name', 'tester');
  git(dir, 'config', 'user.email', 'tester@example.com');
  return dir;
}

const branchFile = (remote) => git(remote, 'show', `${IMAGES_BRANCH}:images.yaml`);
const tagsOn = (remote) => parseImages(branchFile(remote));

// --- the file ----------------------------------------------------------------

test('the tags are written under images:, one line per app, in a fixed order', () => {
  const text = withTags('', { 'osaan-ui': sha(2), 'employee-service': sha(3) });
  assert.match(text, /^# .*\n(# .*\n)*images:\n {2}employee-service: "3{40}"\n {2}osaan-ui: "2{40}"\n$/);
  assert.deepEqual(parseImages(text), { 'employee-service': sha(3), 'osaan-ui': sha(2) });
});

test('recording one app leaves the others exactly as they were', () => {
  const before = withTags('', Object.fromEntries(IMAGE_APPS.map((app, i) => [app, sha(i + 1)])));
  const after = withTags(before, { 'skill-catalog-service': sha('a') });
  const changed = before.split('\n').filter((line, i) => line !== after.split('\n')[i]);
  assert.deepEqual(changed, [`  skill-catalog-service: "${sha(2)}"`]);
  assert.equal(after.split('\n').length, before.split('\n').length);
});

test('a tag that is not a full commit SHA is refused, latest above all', () => {
  for (const tag of ['latest', 'main', '3f2a', sha('a').toUpperCase(), `${sha(1)}1`, '', sha(1).slice(1)]) {
    assert.throws(() => withTags(seeded(), { 'osaan-ui': tag }), /not a full commit SHA/, tag);
  }
});

test('an app that no ArgoCD application deploys is refused, and so is a key the script does not know', () => {
  assert.throws(() => withTags(seeded(), { 'osaan-ui-e2e': sha(2) }), /unknown app "osaan-ui-e2e"/);
  assert.throws(() => withTags(`${seeded()}  mystery: ${sha(2)}\n`, { 'osaan-ui': sha(2) }), /unknown app "mystery"/);
});

test('a tag of only digits is written quoted, so YAML reads it as text', () => {
  assert.match(withTags('', { 'osaan-ui': sha(0) }), /osaan-ui: "0{40}"/);
  assert.deepEqual(parseImages(withTags('', { 'osaan-ui': sha(0) })), { 'osaan-ui': sha(0) });
});

test('a file that is not the expected shape is refused rather than rewritten', () => {
  assert.throws(() => parseImages('images:\n  osaan-ui: latest\n'), /not a full commit SHA/);
  assert.throws(() => parseImages('osaan-ui: 1\n'), /expected/);
  assert.throws(() => parseImages(`images:\n  osaan-ui: ${sha(1)}\n  osaan-ui: ${sha(2)}\n`), /twice/);
});

test('the app list is the list of Osaan applications that cluster-verify and the ApplicationSets use', async () => {
  const { APPS } = await import('./cluster-verify.mjs');
  assert.deepEqual([...IMAGE_APPS].sort(), APPS.map((a) => a.name).sort());
});

// --- the branch ----------------------------------------------------------------

test('the tag is committed to the branch, which holds images.yaml and nothing else', () => {
  const remote = origin();
  const result = recordImageTags({ cwd: clone(remote), tags: { 'osaan-ui': sha(2) } });
  assert.equal(result.pushed, true);
  assert.equal(tagsOn(remote)['osaan-ui'], sha(2));
  assert.equal(git(remote, 'ls-tree', '-r', '--name-only', IMAGES_BRANCH), 'images.yaml');
  assert.equal(git(remote, 'rev-list', '--count', IMAGES_BRANCH), '2');
  assert.match(git(remote, 'log', '-1', '--format=%s', IMAGES_BRANCH), /osaan-ui/);
});

test('a build that changes one app leaves every other app on the branch untouched', () => {
  const remote = origin({ seed: withTags('', Object.fromEntries(IMAGE_APPS.map((app, i) => [app, sha(i + 1)]))) });
  const was = tagsOn(remote);
  recordImageTags({ cwd: clone(remote), tags: { 'competence-profile-service': sha('b') } });
  const now = tagsOn(remote);
  assert.deepEqual(Object.keys(now), Object.keys(was));
  for (const app of IMAGE_APPS) assert.equal(now[app], app === 'competence-profile-service' ? sha('b') : was[app], app);
});

test('the checkout of dev is left as it was: no branch switch, no file written', () => {
  const remote = origin();
  const cwd = clone(remote);
  recordImageTags({ cwd, tags: { 'osaan-ui': sha(2) } });
  assert.equal(git(cwd, 'status', '--porcelain'), '');
  assert.equal(git(cwd, 'branch', '--show-current'), 'dev');
});

test('recording the tag the branch already has makes no commit', () => {
  const remote = origin();
  const result = recordImageTags({ cwd: clone(remote), tags: { 'osaan-ui': sha(1) } });
  assert.equal(result.pushed, false);
  assert.equal(git(remote, 'rev-list', '--count', IMAGES_BRANCH), '1');
});

test('a branch that was not seeded is an error that says so, and nothing is created', () => {
  const remote = origin({ seed: null });
  assert.throws(() => recordImageTags({ cwd: clone(remote), tags: { 'osaan-ui': sha(2) } }), /osaan-dev-images does not exist/);
  assert.equal(git(remote, 'branch', '--list', IMAGES_BRANCH), '');
});

test('two builds that overlap both land, whichever pushes second', () => {
  const remote = origin();
  const a = clone(remote);
  const b = clone(remote);
  // A has read the branch and is about to push when B's tag lands.
  let interleaved = false;
  const resultA = recordImageTags({
    cwd: a,
    tags: { 'employee-service': sha(2) },
    beforePush: () => {
      if (interleaved) return;
      interleaved = true;
      recordImageTags({ cwd: b, tags: { 'osaan-ui': sha(3) } });
    },
  });
  assert.equal(resultA.attempts, 2, 'the rejected push is retried on top of what landed');
  assert.deepEqual({ ...tagsOn(remote) }, { ...parseImages(seeded()), 'employee-service': sha(2), 'osaan-ui': sha(3) });
  assert.equal(git(remote, 'rev-list', '--count', IMAGES_BRANCH), '3');
});

test('two builds that overlap on the same app keep the one that pushes last', () => {
  const remote = origin();
  let interleaved = false;
  recordImageTags({
    cwd: clone(remote),
    tags: { 'osaan-ui': sha(2) },
    beforePush: () => {
      if (interleaved) return;
      interleaved = true;
      recordImageTags({ cwd: clone(remote), tags: { 'osaan-ui': sha(3) } });
    },
  });
  assert.equal(tagsOn(remote)['osaan-ui'], sha(2));
});

test('separate script runs started together all land', async () => {
  const remote = origin();
  const apps = IMAGE_APPS.slice(0, 5);
  await Promise.all(
    apps.map((app, i) => exec('node', [SCRIPT, '--sha', sha(i + 2), app], { cwd: clone(remote) })),
  );
  const tags = tagsOn(remote);
  apps.forEach((app, i) => assert.equal(tags[app], sha(i + 2), app));
  assert.equal(git(remote, 'rev-list', '--count', IMAGES_BRANCH), String(apps.length + 1));
});

test('a push that keeps being rejected gives up with an error instead of overwriting the branch', () => {
  const remote = origin();
  let n = 10;
  assert.throws(
    () =>
      recordImageTags({
        cwd: clone(remote),
        tags: { 'osaan-ui': sha(2) },
        attempts: 3,
        beforePush: () => recordImageTags({ cwd: clone(remote), tags: { 'employee-service': sha(n++ % 10) } }),
      }),
    /could not push osaan-dev-images after 3 attempts/,
  );
  assert.equal(tagsOn(remote)['osaan-ui'], sha(1), 'the losing build changed nothing');
});

test('the script never force-pushes', () => {
  const source = readFileSync(SCRIPT, 'utf8');
  assert.doesNotMatch(source, /--force|-f['"]|\+refs|--delete/);
});

// --- the command line ------------------------------------------------------------

test('the command records the apps named on its command line at the given SHA', () => {
  const remote = origin();
  execFileSync('node', [SCRIPT, '--sha', sha(4), 'osaan-ui', 'osaan-admin-ui'], { cwd: clone(remote) });
  const tags = tagsOn(remote);
  assert.equal(tags['osaan-ui'], sha(4));
  assert.equal(tags['osaan-admin-ui'], sha(4));
  assert.equal(tags['employee-service'], sha(1));
});

test('the command refuses latest and unknown apps with a non-zero exit', () => {
  const remote = origin();
  const cwd = clone(remote);
  for (const args of [['--sha', 'latest', 'osaan-ui'], ['--sha', sha(4), 'nope'], ['--sha', sha(4)], ['osaan-ui']]) {
    assert.throws(() => execFileSync('node', [SCRIPT, ...args], { cwd, stdio: 'pipe' }), args.join(' '));
  }
  assert.equal(git(remote, 'rev-list', '--count', IMAGES_BRANCH), '1');
});
