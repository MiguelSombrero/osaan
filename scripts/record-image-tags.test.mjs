// Runs against bare repositories, without CI or GitHub.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { APP_NAMES } from './apps.mjs';
import { IMAGES_BRANCH, parseImages, pushedApps, recordImageTags, withTags } from './record-image-tags.mjs';

const exec = promisify(execFile);
const SCRIPT = fileURLToPath(new URL('./record-image-tags.mjs', import.meta.url));
const sha = (n) => String(n).repeat(40).slice(0, 40);
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

// The seeded file the PO commits to the branch: every app at some commit.
const seeded = (tag = sha(1)) => withTags('', Object.fromEntries(APP_NAMES.map((app) => [app, tag])));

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

function clone(remote) {
  const dir = join(scratch, `clone-${++counter}`);
  git(scratch, 'clone', '--quiet', remote, dir);
  git(dir, 'config', 'user.name', 'tester');
  git(dir, 'config', 'user.email', 'tester@example.com');
  return dir;
}

// Commits on dev, oldest first, as the SHAs a build would carry. Make them
// before cloning, or fetch them into a clone that is already there.
function commitsOnDev(remote, count) {
  const work = clone(remote);
  const shas = [];
  for (let i = 0; i < count; i++) {
    git(work, 'commit', '--quiet', '--allow-empty', '-m', `change ${i}`);
    shas.push(git(work, 'rev-parse', 'HEAD'));
  }
  git(work, 'push', '--quiet', 'origin', 'dev');
  return shas;
}

const branchFile = (remote) => git(remote, 'show', `${IMAGES_BRANCH}:images.yaml`);
const tagsOn = (remote) => parseImages(branchFile(remote));

test('the tags are written under images:, one line per app, in a fixed order', () => {
  const text = withTags('', { 'osaan-ui': sha(2), 'employee-service': sha(3) });
  assert.match(text, /^# .*\n(# .*\n)*images:\n {2}employee-service: "3{40}"\n {2}osaan-ui: "2{40}"\n$/);
  assert.deepEqual(parseImages(text), { 'employee-service': sha(3), 'osaan-ui': sha(2) });
});

test('recording one app leaves the others exactly as they were', () => {
  const before = withTags('', Object.fromEntries(APP_NAMES.map((app, i) => [app, sha(i + 1)])));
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
});

const withRemovedApp = (text = seeded()) => `${text}  mystery: "${sha(9)}"\n`;

test('an entry for an app the registry no longer lists is passed over, and the next recording drops it', () => {
  assert.deepEqual(parseImages(withRemovedApp()), parseImages(seeded()));
  const next = withTags(withRemovedApp(), { 'osaan-ui': sha(2) });
  assert.doesNotMatch(next, /mystery/);
  assert.equal(parseImages(next)['osaan-ui'], sha(2));
  assert.equal(parseImages(next)['employee-service'], sha(1));
});

test('an entry for a removed app is still refused when it is not the shape the script writes', () => {
  assert.throws(() => parseImages(withRemovedApp().replace(`"${sha(9)}"`, 'latest')), /not a full commit SHA/);
  assert.throws(() => parseImages(`${withRemovedApp()}  mystery: "${sha(8)}"\n`), /twice/);
  assert.throws(() => parseImages(`${seeded()}  Mystery: "${sha(9)}"\n`), /expected/);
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
  const remote = origin({ seed: withTags('', Object.fromEntries(APP_NAMES.map((app, i) => [app, sha(i + 1)]))) });
  const was = tagsOn(remote);
  recordImageTags({ cwd: clone(remote), tags: { 'competence-profile-service': sha('b') } });
  const now = tagsOn(remote);
  assert.deepEqual(Object.keys(now), Object.keys(was));
  for (const app of APP_NAMES) assert.equal(now[app], app === 'competence-profile-service' ? sha('b') : was[app], app);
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

test('a branch that still names a removed app records the other apps and drops that name', () => {
  const remote = origin({ seed: withRemovedApp() });
  const result = recordImageTags({ cwd: clone(remote), tags: { 'osaan-ui': sha(2) } });
  assert.equal(result.pushed, true);
  assert.doesNotMatch(branchFile(remote), /mystery/);
  assert.deepEqual(tagsOn(remote), { ...parseImages(seeded()), 'osaan-ui': sha(2) });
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
  const apps = APP_NAMES.slice(0, 5);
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

const everyAppAt = (tag) => seeded(tag);

test('a build that finishes late records nothing over a newer commit, and says which tag it kept', () => {
  const remote = origin({ seed: null });
  const [, older, newer] = commitsOnDev(remote, 3);
  const work = clone(remote);
  git(work, 'checkout', '--quiet', '--orphan', IMAGES_BRANCH);
  writeFileSync(join(work, 'images.yaml'), everyAppAt(newer));
  git(work, 'add', 'images.yaml');
  git(work, 'commit', '--quiet', '-m', 'Seed the image tags');
  git(work, 'push', '--quiet', 'origin', IMAGES_BRANCH);

  const result = recordImageTags({ cwd: clone(remote), tags: { 'osaan-ui': older } });
  assert.equal(result.pushed, false);
  assert.deepEqual(result.kept, { 'osaan-ui': newer });
  assert.equal(tagsOn(remote)['osaan-ui'], newer);
  assert.equal(git(remote, 'rev-list', '--count', IMAGES_BRANCH), '1');
});

test('a build records the apps whose tag it moves forward and keeps the ones it would move back', () => {
  const remote = origin({ seed: null });
  const [first, second, third] = commitsOnDev(remote, 3);
  const work = clone(remote);
  git(work, 'checkout', '--quiet', '--orphan', IMAGES_BRANCH);
  writeFileSync(join(work, 'images.yaml'), withTags(everyAppAt(first), { 'osaan-ui': third }));
  git(work, 'add', 'images.yaml');
  git(work, 'commit', '--quiet', '-m', 'Seed the image tags');
  git(work, 'push', '--quiet', 'origin', IMAGES_BRANCH);

  const result = recordImageTags({ cwd: clone(remote), tags: { 'osaan-ui': second, 'osaan-admin-ui': second } });
  assert.equal(result.pushed, true);
  assert.deepEqual(result.kept, { 'osaan-ui': third });
  assert.equal(tagsOn(remote)['osaan-ui'], third);
  assert.equal(tagsOn(remote)['osaan-admin-ui'], second);
  assert.match(git(remote, 'log', '-1', '--format=%s', IMAGES_BRANCH), /osaan-admin-ui/);
  assert.doesNotMatch(git(remote, 'log', '-1', '--format=%s', IMAGES_BRANCH), /osaan-ui/);
});

test('the slower of two builds of the same app loses even when it pushes second', () => {
  // The build of the older commit has read the branch and is about to push
  // when the build of the newer commit records its tag.
  const remote = origin();
  const [, older, newer] = commitsOnDev(remote, 3);
  let interleaved = false;
  const result = recordImageTags({
    cwd: clone(remote),
    tags: { 'osaan-ui': older },
    beforePush: () => {
      if (interleaved) return;
      interleaved = true;
      recordImageTags({ cwd: clone(remote), tags: { 'osaan-ui': newer } });
    },
  });
  assert.equal(result.attempts, 2);
  assert.equal(result.pushed, false);
  assert.equal(tagsOn(remote)['osaan-ui'], newer);
});

test('a recorded commit that landed on dev after the checkout was made still counts as newer', () => {
  const remote = origin({ seed: null });
  const [first, second] = commitsOnDev(remote, 2);
  const cwd = clone(remote); // the CI job's checkout: dev as of `second`
  const [third] = commitsOnDev(remote, 1); // a later push, built and recorded meanwhile
  const work = clone(remote);
  git(work, 'checkout', '--quiet', '--orphan', IMAGES_BRANCH);
  writeFileSync(join(work, 'images.yaml'), withTags(everyAppAt(first), { 'osaan-ui': third }));
  git(work, 'add', 'images.yaml');
  git(work, 'commit', '--quiet', '-m', 'Seed the image tags');
  git(work, 'push', '--quiet', 'origin', IMAGES_BRANCH);

  const result = recordImageTags({ cwd, tags: { 'osaan-ui': second } });
  assert.deepEqual(result.kept, { 'osaan-ui': third });
  assert.equal(tagsOn(remote)['osaan-ui'], third);
});

test('a recorded commit that no longer exists is replaced, as it cannot be compared', () => {
  const remote = origin();
  const [, newer] = commitsOnDev(remote, 2);
  const result = recordImageTags({ cwd: clone(remote), tags: { 'osaan-ui': newer } });
  assert.equal(result.pushed, true);
  assert.deepEqual(result.kept, {});
  assert.equal(tagsOn(remote)['osaan-ui'], newer);
});

test('the command says which apps it kept at a newer commit', () => {
  const remote = origin({ seed: null });
  const [, older, newer] = commitsOnDev(remote, 3);
  const work = clone(remote);
  git(work, 'checkout', '--quiet', '--orphan', IMAGES_BRANCH);
  writeFileSync(join(work, 'images.yaml'), everyAppAt(newer));
  git(work, 'add', 'images.yaml');
  git(work, 'commit', '--quiet', '-m', 'Seed the image tags');
  git(work, 'push', '--quiet', 'origin', IMAGES_BRANCH);

  const out = execFileSync('node', [SCRIPT, '--sha', older, 'osaan-ui'], { cwd: clone(remote), encoding: 'utf8' });
  assert.match(out, new RegExp(`keeping osaan-ui at ${newer}.*${older.slice(0, 7)}`));
});

test('the apps to record are the ones whose image a build leg pushed, whatever happened to the other legs', () => {
  const dir = mkdtempSync(join(scratch, 'pushed-'));
  // The services matrix ran four legs and competence-matching-service failed:
  // it left no marker, the other three did.
  for (const app of ['skill-catalog-service', 'employee-service', 'competence-profile-service', 'osaan-ui']) writeFileSync(join(dir, app), '');
  assert.deepEqual(pushedApps(dir), ['employee-service', 'skill-catalog-service', 'competence-profile-service', 'osaan-ui']);
});

test('no marker, or no directory because no leg ran, means nothing to record', () => {
  assert.deepEqual(pushedApps(mkdtempSync(join(scratch, 'pushed-'))), []);
  assert.deepEqual(pushedApps(join(scratch, 'never-downloaded')), []);
});

test('a marker for an app that no ArgoCD application deploys is refused', () => {
  const dir = mkdtempSync(join(scratch, 'pushed-'));
  writeFileSync(join(dir, 'osaan-ui-e2e'), '');
  assert.throws(() => pushedApps(dir), /unknown app "osaan-ui-e2e"/);
});

test('the command records the apps in the pushed directory, and nothing when there are none', () => {
  const remote = origin();
  const cwd = clone(remote);
  const dir = mkdtempSync(join(scratch, 'pushed-'));
  const empty = execFileSync('node', [SCRIPT, '--sha', sha(4), '--pushed', dir], { cwd, encoding: 'utf8' });
  assert.match(empty, /no image to record/i);
  assert.equal(git(remote, 'rev-list', '--count', IMAGES_BRANCH), '1');

  writeFileSync(join(dir, 'employee-service'), '');
  writeFileSync(join(dir, 'osaan-ui'), '');
  execFileSync('node', [SCRIPT, '--sha', sha(4), '--pushed', dir], { cwd });
  const tags = tagsOn(remote);
  assert.equal(tags['employee-service'], sha(4));
  assert.equal(tags['osaan-ui'], sha(4));
  assert.equal(tags['skill-catalog-service'], sha(1));
});

test('the script never force-pushes', () => {
  const source = readFileSync(SCRIPT, 'utf8');
  assert.doesNotMatch(source, /--force|-f['"]|\+refs|--delete/);
});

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
