// Runs against a bare repository.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IMAGES_BRANCH, withTags } from './record-image-tags.mjs';
import { runningImages } from './running-images.mjs';
import { bareRepository, clone, commitTo, scratchDirectory } from './test-support/git.mjs';

const scratch = scratchDirectory('running-images');
const remote = bareRepository(scratch.path('origin'));
const work = clone(remote, scratch.path('work'));

test('a repository with no recorded tags fails rather than scan nothing', () => {
  assert.throws(() => runningImages({ cwd: work }), /no image tag/);
});

test('each recorded app is scanned in its own Docker Hub repository, at its recorded tag', () => {
  // The admin backend's repository is not named like the app; osaan-ui has not been built yet.
  const images = withTags('', { 'employee-service': 'a'.repeat(40), 'osaan-admin-backend': 'b'.repeat(40) });
  commitTo(remote, IMAGES_BRANCH, [{ files: { 'images.yaml': images } }], { parent: null });

  assert.deepEqual(runningImages({ cwd: work }), [
    { app: 'employee-service', image: 'osaan-employee-service', tag: 'a'.repeat(40) },
    { app: 'osaan-admin-backend', image: 'osaan-admin-ui-backend', tag: 'b'.repeat(40) },
  ]);
});
