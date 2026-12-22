import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncRoot } from './prune-worktrees.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'prune-worktrees.mjs');
const CLAUDE_SETTINGS = join(dirname(SCRIPT), '..', '.claude', 'settings.json');
const CODEX_HOOKS = join(dirname(SCRIPT), '..', '.codex', 'hooks.json');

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

// Merges as GitHub does: a merge commit whose second parent is the branch tip.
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

// What Codex does at a session start: it runs, in the session's directory and
// through a shell, the SessionStart hooks whose matcher, a regular expression,
// matches the start's source, with the event's payload on stdin. Only this script's.
function codexSessionStart(cwd, source) {
  const { hooks } = JSON.parse(readFileSync(CODEX_HOOKS, 'utf8'));
  const payload = JSON.stringify({
    session_id: 'test', transcript_path: null, cwd, hook_event_name: 'SessionStart',
    model: 'test', permission_mode: 'default', source,
  });
  return (hooks.SessionStart ?? [])
    .filter((entry) => new RegExp(entry.matcher ?? '').test(source))
    .flatMap((entry) => entry.hooks.filter((hook) => hook.command?.includes('prune-worktrees')))
    .map((hook) => spawnSync('/bin/sh', ['-c', hook.command], { cwd, env: ENV, encoding: 'utf8', input: payload }));
}

for (const source of ['startup', 'resume']) {
  test(`a Codex session ${source} in the main checkout removes the merged worktree through .codex/hooks.json`, () => {
    const s = sandbox();
    try {
      s.worktree('merged', { merged: true });
      s.worktree('open', { merged: false });
      s.push();

      const results = codexSessionStart(s.repo, source);

      assert.equal(results.length, 1, `one SessionStart command prunes on ${source}`);
      const [result] = results;
      assert.equal(result.status, 0, result.stderr);
      assert.equal(s.exists('merged'), false);
      assert.equal(s.branch('merged'), false);
      assert.equal(s.exists('open'), true);
      assert.match(JSON.parse(result.stdout).systemMessage, /removed 1 merged worktree: merged\b/);
    } finally {
      s.cleanup();
    }
  });
}

// The root checkout is where Claude Code loads the project's skills and agents
// from, whichever worktree the session works in.
function rootSandbox() {
  const s = sandbox();
  s.push();
  // Another clone moves origin/dev ahead, as a merged pull request does.
  const other = join(s.root, 'other');
  git(s.root, 'clone', '--quiet', '--branch', 'dev', join(s.root, 'origin.git'), other);
  const commit = (cwd, file, content = file) => {
    writeFileSync(join(cwd, file), content);
    git(cwd, 'add', '.');
    git(cwd, 'commit', '--quiet', '-m', `Add ${file}`);
  };
  return {
    ...s,
    commit,
    originAdvances: (file = 'skill.md') => {
      git(other, 'pull', '--quiet', '--ff-only', 'origin', 'dev');
      commit(other, file);
      git(other, 'push', '--quiet', 'origin', 'dev');
      git(s.repo, 'fetch', '--quiet', 'origin');
    },
    head: () => git(s.repo, 'rev-parse', 'HEAD'),
    originHead: () => git(s.repo, 'rev-parse', 'refs/remotes/origin/dev'),
    branchName: () => git(s.repo, 'branch', '--show-current'),
  };
}

test('syncRoot fast-forwards a clean dev root and ignores an untracked file', () => {
  const s = rootSandbox();
  try {
    s.originAdvances();
    mkdirSync(join(s.repo, 'maildir'));
    writeFileSync(join(s.repo, 'maildir', 'mail'), 'not part of the repository');

    const result = syncRoot({ root: s.repo });

    assert.equal(result.updated, true);
    assert.equal(result.warning, undefined);
    assert.equal(s.head(), s.originHead());
    assert.equal(existsSync(join(s.repo, 'skill.md')), true);
    assert.equal(existsSync(join(s.repo, 'maildir', 'mail')), true);
  } finally {
    s.cleanup();
  }
});

test('syncRoot says nothing about a dev root that is already current', () => {
  const s = rootSandbox();
  try {
    assert.deepEqual(syncRoot({ root: s.repo }), {});
  } finally {
    s.cleanup();
  }
});

test('syncRoot leaves a feature branch alone and warns with its name', () => {
  const s = rootSandbox();
  try {
    git(s.repo, 'switch', '--quiet', '-c', 'feature/old');
    s.originAdvances();
    const before = s.head();

    const { updated, warning } = syncRoot({ root: s.repo });

    assert.equal(updated, undefined);
    assert.match(warning, /feature\/old/);
    assert.match(warning, /stale/);
    assert.match(warning, /PO/);
    assert.equal(s.head(), before);
    assert.equal(s.branchName(), 'feature/old');
  } finally {
    s.cleanup();
  }
});

test('syncRoot leaves a diverged dev, and a dev ahead of origin, alone and warns', () => {
  for (const originMoves of [true, false]) {
    const s = rootSandbox();
    try {
      s.commit(s.repo, 'local-only.md');
      if (originMoves) s.originAdvances();
      const before = s.head();

      const { updated, warning } = syncRoot({ root: s.repo });

      assert.equal(updated, undefined);
      assert.match(warning, /"dev"/);
      assert.match(warning, /origin\/dev/);
      assert.equal(s.head(), before);
    } finally {
      s.cleanup();
    }
  }
});

test('syncRoot leaves a dev root with a modified tracked file alone and warns', () => {
  const s = rootSandbox();
  try {
    s.originAdvances();
    const before = s.head();
    writeFileSync(join(s.repo, '.gitignore'), 'changed\n');

    const { updated, warning } = syncRoot({ root: s.repo });

    assert.equal(updated, undefined);
    assert.match(warning, /uncommitted/);
    assert.equal(s.head(), before);
    assert.equal(readFileSync(join(s.repo, '.gitignore'), 'utf8'), 'changed\n');
  } finally {
    s.cleanup();
  }
});

test('syncRoot warns when an untracked file blocks the fast-forward, and leaves it', () => {
  const s = rootSandbox();
  try {
    s.originAdvances('skill.md');
    writeFileSync(join(s.repo, 'skill.md'), 'mine');
    const before = s.head();

    const { updated, warning } = syncRoot({ root: s.repo });

    assert.equal(updated, undefined);
    assert.match(warning, /could not fast-forward/);
    assert.equal(s.head(), before);
    assert.equal(readFileSync(join(s.repo, 'skill.md'), 'utf8'), 'mine');
  } finally {
    s.cleanup();
  }
});

test('syncRoot warns about a detached HEAD', () => {
  const s = rootSandbox();
  try {
    git(s.repo, 'switch', '--quiet', '--detach');
    assert.match(syncRoot({ root: s.repo }).warning, /detached HEAD/);
  } finally {
    s.cleanup();
  }
});

test('syncRoot with dryRun reports the update and moves nothing', () => {
  const s = rootSandbox();
  try {
    s.originAdvances();
    const before = s.head();
    assert.equal(syncRoot({ root: s.repo, dryRun: true }).updated, true);
    assert.equal(s.head(), before);
  } finally {
    s.cleanup();
  }
});

// What Claude Code does at a session start: it runs, in the session's
// directory, the SessionStart hooks whose matcher matches the source (only this
// script's here), with CLAUDE_PROJECT_DIR set to the session's own checkout.
function claudeSessionStart(cwd, source = 'startup') {
  const { hooks } = JSON.parse(readFileSync(join(cwd, '.claude', 'settings.json'), 'utf8'));
  const payload = JSON.stringify({ hook_event_name: 'SessionStart', source, cwd });
  return hooks.SessionStart
    .filter((entry) => new RegExp(entry.matcher ?? '').test(source))
    .flatMap((entry) => entry.hooks.filter((hook) => hook.command?.includes('prune-worktrees')))
    .map((hook) => spawnSync('/bin/sh', ['-c', hook.command], {
      cwd, env: { ...ENV, CLAUDE_PROJECT_DIR: cwd }, encoding: 'utf8', input: payload,
    }));
}

// The sandbox's worktrees carry the repository's own .claude/settings.json.
function withClaudeSettings(s) {
  mkdirSync(join(s.repo, '.claude'), { recursive: true });
  copyFileSync(CLAUDE_SETTINGS, join(s.repo, '.claude', 'settings.json'));
  git(s.repo, 'add', '.');
  git(s.repo, 'commit', '--quiet', '-m', 'Add the Claude settings');
  s.push();
}

test('a Claude Code session start in a worktree fast-forwards a stale dev root', () => {
  const s = rootSandbox();
  try {
    withClaudeSettings(s);
    const session = s.worktree('session', { merged: false });
    s.originAdvances();
    const before = s.head();

    const results = claudeSessionStart(session);

    assert.equal(results.length, 1);
    assert.equal(results[0].status, 0, results[0].stderr);
    assert.equal(s.head(), s.originHead());
    assert.notEqual(s.head(), before);
    assert.match(JSON.parse(results[0].stdout).systemMessage, /fast-forwarded the root checkout/);
  } finally {
    s.cleanup();
  }
});

test('a Claude Code session start warns in the message and the added context when the root is on another branch', () => {
  const s = rootSandbox();
  try {
    withClaudeSettings(s);
    const session = s.worktree('session', { merged: false });
    git(s.repo, 'switch', '--quiet', '-c', 'feature/old');
    const before = s.head();

    const [result] = claudeSessionStart(session);

    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.match(output.systemMessage, /feature\/old/);
    assert.match(output.hookSpecificOutput.additionalContext, /feature\/old/);
    assert.equal(output.hookSpecificOutput.hookEventName, 'SessionStart');
    assert.equal(s.head(), before);
    assert.equal(s.branchName(), 'feature/old');
  } finally {
    s.cleanup();
  }
});

test('a Codex session start leaves the root checkout alone, since Codex loads skills from its own worktree', () => {
  const s = rootSandbox();
  try {
    s.worktree('merged', { merged: true });
    s.push();
    git(s.repo, 'switch', '--quiet', '-c', 'feature/old');
    s.originAdvances();
    const before = s.head();

    const [result] = codexSessionStart(s.repo, 'startup');

    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stdout, /feature\/old/);
    assert.equal(s.head(), before);
  } finally {
    s.cleanup();
  }
});
