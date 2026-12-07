import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'prune-worktrees.mjs');

// Git with no user or system configuration, so signing or hooks set on the
// host cannot change what the sandbox does.
const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
};

function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, env: ENV, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}

// A throwaway origin and a checkout of it whose dev carries this script, with
// one worktree per case under .claude/worktrees/. A merged worktree's branch
// is merged into dev the way GitHub merges a pull request: a merge commit
// whose second parent is the branch tip.
function sandbox() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'prune-worktrees-')));
  const origin = join(root, 'origin.git');
  const repo = join(root, 'repo');
  git(root, 'init', '--quiet', '--bare', origin);
  git(root, 'init', '--quiet', '-b', 'dev', repo);
  mkdirSync(join(repo, 'scripts'));
  copyFileSync(SCRIPT, join(repo, 'scripts', 'prune-worktrees.mjs'));
  writeFileSync(join(repo, '.gitignore'), 'node_modules/\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '--quiet', '-m', 'Initial');
  git(repo, 'remote', 'add', 'origin', origin);

  const worktree = (name, { merged }) => {
    const path = join(repo, '.claude', 'worktrees', name);
    git(repo, 'worktree', 'add', '--quiet', '-b', `iteration-1/${name}`, path, 'dev');
    if (merged) {
      writeFileSync(join(path, `${name}.txt`), name);
      git(path, 'add', '.');
      git(path, 'commit', '--quiet', '-m', `Implement ${name}`);
      git(repo, 'merge', '--quiet', '--no-ff', '-m', `Merge pull request from iteration-1/${name}`, `iteration-1/${name}`);
    }
    return path;
  };
  const exists = (name) => existsSync(join(repo, '.claude', 'worktrees', name));
  const branch = (name) => spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/iteration-1/${name}`], { cwd: repo, env: ENV }).status === 0;
  // Runs the copy of the script in `from`, a worktree, from outside every
  // worktree, so only the script's own path makes `from` the current one.
  const run = (from, args = [], input = '') => spawnSync(process.execPath, [join(from, 'scripts', 'prune-worktrees.mjs'), ...args], {
    cwd: root, env: ENV, encoding: 'utf8', input,
  });
  return { root, repo, worktree, exists, branch, run, push: () => git(repo, 'push', '--quiet', 'origin', 'dev'), cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test('removes only a merged, clean, unlocked, idle worktree that is not the current one', () => {
  const s = sandbox();
  let sleeper;
  try {
    const merged = s.worktree('merged', { merged: true });
    const dirty = s.worktree('dirty', { merged: true });
    const locked = s.worktree('locked', { merged: true });
    const busy = s.worktree('busy', { merged: true });
    const current = s.worktree('current', { merged: true });
    // A fresh branch at dev's tip is contained in dev, but no pull request merged it.
    s.worktree('contained', { merged: false });
    s.push();
    // Ignored files, such as installed dependencies, are what removal frees.
    mkdirSync(join(merged, 'node_modules'));
    writeFileSync(join(merged, 'node_modules', 'package.json'), '{}');
    writeFileSync(join(dirty, 'notes.md'), 'untracked work');
    git(s.repo, 'worktree', 'lock', locked);
    sleeper = spawn('sleep', ['60'], { cwd: busy, stdio: 'ignore' });

    const payload = JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', cwd: current });
    const result = s.run(current, ['--hook'], payload);

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(
      ['merged', 'dirty', 'locked', 'busy', 'current', 'contained'].filter(s.exists),
      ['dirty', 'locked', 'busy', 'current', 'contained'],
    );
    assert.equal(s.branch('merged'), false);
    assert.equal(s.branch('dirty'), true);
    const output = JSON.parse(result.stdout);
    assert.match(output.systemMessage, /removed 1 merged worktree: merged\b/);
    assert.doesNotMatch(result.stdout, new RegExp(s.root));
  } finally {
    sleeper?.kill();
    s.cleanup();
  }
});

// git itself refuses to remove a dirty or locked worktree without --force, so
// only the listing shows whether the script checks them.
test('--dry-run lists only what it would remove, and removes nothing', () => {
  const s = sandbox();
  try {
    const current = s.worktree('current', { merged: false });
    s.worktree('merged', { merged: true });
    const dirty = s.worktree('dirty', { merged: true });
    const locked = s.worktree('locked', { merged: true });
    s.push();
    writeFileSync(join(dirty, 'notes.md'), 'untracked work');
    git(s.repo, 'worktree', 'lock', locked);

    const result = s.run(current, ['--dry-run']);

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.stdout.split('\n').filter((line) => line.startsWith('would remove')), ['would remove merged (branch iteration-1/merged)']);
    assert.match(result.stdout, /^kept current: the current session's worktree$/m);
    assert.equal(s.exists('merged'), true);
    assert.equal(s.branch('merged'), true);
  } finally {
    s.cleanup();
  }
});

test('a failed fetch removes nothing and still exits 0', () => {
  const s = sandbox();
  try {
    const current = s.worktree('current', { merged: false });
    s.worktree('merged', { merged: true });
    s.push();
    git(s.repo, 'fetch', '--quiet', 'origin');
    git(s.repo, 'remote', 'set-url', 'origin', join(s.root, 'missing.git'));

    const result = s.run(current, ['--hook'], '{}');

    assert.equal(result.status, 0, result.stderr);
    assert.equal(s.exists('merged'), true);
    assert.match(JSON.parse(result.stdout).systemMessage, /could not fetch origin\/dev; removed nothing/);
  } finally {
    s.cleanup();
  }
});
