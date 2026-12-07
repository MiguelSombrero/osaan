// What the weekly vulnerability scan reads: the images the cluster runs, as
// images.yaml on osaan-dev-images records them. Run against a bare repository.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { IMAGES_BRANCH, withTags } from './record-image-tags.mjs';
import { runningImages } from './running-images.mjs';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

let scratch;
let work;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'running-images-'));
  const remote = join(scratch, 'origin');
  git(scratch, 'init', '--quiet', '--bare', remote);
  work = join(scratch, 'work');
  git(scratch, 'clone', '--quiet', remote, work);
});
after(() => rmSync(scratch, { recursive: true, force: true }));

test('a repository with no recorded tags fails rather than scan nothing', () => {
  assert.throws(() => runningImages({ cwd: work }), /no image tag/);
});

test('each recorded app is scanned in its own Docker Hub repository, at its recorded tag', () => {
  git(work, 'checkout', '--quiet', '--orphan', IMAGES_BRANCH);
  // The admin backend's repository is not named like the app; osaan-ui has not been built yet.
  writeFileSync(join(work, 'images.yaml'), withTags('', {
    'employee-service': 'a'.repeat(40),
    'osaan-admin-backend': 'b'.repeat(40),
  }));
  git(work, 'add', 'images.yaml');
  git(work, '-c', 'user.name=tester', '-c', 'user.email=tester@example.com', 'commit', '--quiet', '-m', 'tags');
  git(work, 'push', '--quiet', 'origin', IMAGES_BRANCH);

  assert.deepEqual(runningImages({ cwd: work }), [
    { app: 'employee-service', image: 'osaan-employee-service', tag: 'a'.repeat(40) },
    { app: 'osaan-admin-backend', image: 'osaan-admin-ui-backend', tag: 'b'.repeat(40) },
  ]);
});
