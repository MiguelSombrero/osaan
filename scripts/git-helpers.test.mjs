import assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gitPaths, repositoryFiles } from './lib/git.mjs';
import { git, scratchDirectory } from './test-support/git.mjs';

const scratch = scratchDirectory('git-helpers');

// Git quotes such a path by default, and a check then skips the file without a word.
test('a path that is not ASCII is listed as the file is named', () => {
  const root = scratch.path('repository');
  git('.', 'init', '--quiet', root);
  for (const file of ['pääsy.yaml', 'deleted.yaml', '.gitignore']) writeFileSync(join(root, file), 'ignored.yaml\n');
  git(root, 'add', '.');
  git(root, 'commit', '--quiet', '-m', 'files');
  rmSync(join(root, 'deleted.yaml'));
  writeFileSync(join(root, 'uusi näkymä.yaml'), '');
  writeFileSync(join(root, 'ignored.yaml'), '');

  assert.deepEqual(gitPaths(root, ['ls-tree', '--name-only', 'HEAD']).sort(), ['.gitignore', 'deleted.yaml', 'pääsy.yaml']);
  assert.deepEqual(repositoryFiles(root).sort(), ['.gitignore', 'pääsy.yaml', 'uusi näkymä.yaml']);
});
