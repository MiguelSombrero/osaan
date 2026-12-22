// Git names the repository in GIT_DIR for a hook that a push from a worktree starts, and
// GIT_DIR wins over the directory a git command runs in.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { bareRepository, git, scratchDirectory } from './test-support/git.mjs';

const HOOK = fileURLToPath(new URL('./hooks/pre-push', import.meta.url));
const HELPER = new URL('./test-support/git.mjs', import.meta.url).href;
const scratch = scratchDirectory('git-environment');

test('the pre-push gate of a worktree does not run with the repository in GIT_DIR', () => {
  const repo = scratch.path('repo');
  git('.', 'init', '--quiet', repo);
  git(repo, 'commit', '--quiet', '--allow-empty', '-m', 'first');
  git(repo, 'remote', 'add', 'origin', bareRepository(scratch.path('origin')));
  mkdirSync(join(repo, '.git', 'hooks'), { recursive: true });
  copyFileSync(HOOK, join(repo, '.git', 'hooks', 'pre-push'));
  const worktree = scratch.path('worktree');
  git(repo, 'worktree', 'add', '--quiet', worktree);

  // Stands in for the `node` that would run the gate.
  const bin = scratch.path('bin');
  const seen = scratch.path('seen');
  mkdirSync(bin);
  writeFileSync(join(bin, 'node'), `#!/bin/sh\necho "$1 \${GIT_DIR-unset}" > "${seen}"\n`);
  chmodSync(join(bin, 'node'), 0o755);
  execFileSync('git', ['push', '--quiet', 'origin', 'HEAD:dev'], { cwd: worktree, env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}` } });

  assert.equal(readFileSync(seen, 'utf8'), 'scripts/verify.mjs unset\n');
});

test('a test that uses the git helper leaves the repository in GIT_DIR alone', () => {
  const real = bareRepository(scratch.path('real'));
  const other = bareRepository(scratch.path('other'));
  const code = `import { commitTo } from ${JSON.stringify(HELPER)}; commitTo(${JSON.stringify(other)}, 'dev', [{}], { parent: null });`;
  execFileSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, GIT_DIR: real } });
  assert.equal(git(real, 'for-each-ref'), '');
  assert.match(git(other, 'for-each-ref'), /refs\/heads\/dev$/);
});
