#!/usr/bin/env node
// Removes the worktrees under .claude/worktrees/ whose pull request has
// merged, with their local branches, and warns when free disk space is low.
// Claude Code and Codex run it at session start (.claude/settings.json,
// .codex/hooks.json).
//
// A worktree goes only when all of these hold, and is kept on any doubt:
// - its HEAD is the second parent of a first-parent merge commit on a freshly
//   fetched origin/dev, so a pull request merged exactly this work (a branch
//   merely contained in dev does not qualify)
// - its tree is clean, untracked files included, so git removes it without
//   --force
// - it is not the current session's worktree, it is not locked, and no
//   process has its working directory inside it
// A failed fetch removes nothing, and the script always exits 0.
//
// Usage:
//   node scripts/prune-worktrees.mjs             remove, and say what it did
//   node scripts/prune-worktrees.mjs --dry-run   say what it would remove
//   node scripts/prune-worktrees.mjs --hook      remove, report as SessionStart hook JSON (payload on stdin)
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, readlinkSync, realpathSync, statfsSync } from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = realpathSync(join(dirname(fileURLToPath(import.meta.url)), '..'));
const MIN_FREE_GB = 20;
const GIT_TIMEOUT_MS = 30_000;
// Each removal deletes a node_modules or target tree; what is left over goes
// at the next session start rather than holding this one up.
const REMOVE_BUDGET_MS = 60_000;

function git(cwd, ...args) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    timeout: GIT_TIMEOUT_MS,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  return result.status === 0 ? result.stdout : null;
}

const real = (path) => {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
};
const inside = (dir, parent) => dir === parent || dir.startsWith(parent + sep);

// `git worktree list --porcelain`: one block per worktree, the main one first.
export function parseWorktrees(porcelain) {
  return porcelain.split('\n\n').filter((block) => block.trim()).map((block) => {
    const worktree = {};
    for (const line of block.split('\n')) {
      const [key, ...rest] = line.split(' ');
      const value = rest.join(' ');
      if (key === 'worktree') worktree.path = value;
      else if (key === 'HEAD') worktree.head = value;
      else if (key === 'branch') worktree.branch = value;
      else if (key === 'locked' || key === 'prunable' || key === 'bare') worktree[key] = true;
    }
    return worktree;
  });
}

// The commits a pull request merged: the second parent of each merge commit
// on origin/dev's first-parent line.
function mergedHeads(cwd) {
  const out = git(cwd, 'rev-list', '--first-parent', '--merges', '--parents', 'refs/remotes/origin/dev');
  if (out === null) return null;
  return new Set(out.split('\n').map((line) => line.split(' ')[2]).filter(Boolean));
}

// Every process's working directory, or null when they cannot be listed.
function processDirectories() {
  if (existsSync('/proc/self/cwd')) {
    const dirs = [];
    for (const pid of readdirSync('/proc').filter((name) => /^\d+$/.test(name))) {
      try {
        dirs.push(readlinkSync(`/proc/${pid}/cwd`));
      } catch {
        // Gone, or another user's.
      }
    }
    return dirs;
  }
  const result = spawnSync('lsof', ['-d', 'cwd', '-Fn'], { encoding: 'utf8', timeout: GIT_TIMEOUT_MS });
  const dirs = (result.stdout ?? '').split('\n').filter((line) => line.startsWith('n')).map((line) => line.slice(1));
  return result.error || dirs.length === 0 ? null : dirs;
}

function toplevel(dir) {
  const out = typeof dir === 'string' && existsSync(dir) ? git(dir, 'rev-parse', '--show-toplevel') : null;
  return out ? real(out.trim()) : null;
}

// What to do with each worktree under .claude/worktrees/: { name, path, branch,
// head, remove, reason }. Null with a reason when nothing can be decided.
export function plan({ root = ROOT, sessionCwd } = {}) {
  if (git(root, 'fetch', '--quiet', '--no-tags', 'origin', '+refs/heads/dev:refs/remotes/origin/dev') === null) {
    return { error: 'could not fetch origin/dev; removed nothing' };
  }
  const listed = git(root, 'worktree', 'list', '--porcelain');
  const merged = mergedHeads(root);
  if (listed === null || merged === null) return { error: 'could not read the worktrees or origin/dev; removed nothing' };

  const worktrees = parseWorktrees(listed);
  const main = real(worktrees[0].path);
  const base = join(main, '.claude', 'worktrees');
  const current = new Set([toplevel(root), toplevel(sessionCwd)].filter(Boolean));
  let busy;

  const decisions = [];
  for (const worktree of worktrees.slice(1)) {
    const path = real(worktree.path);
    if (!path || !inside(path, base) || path === base) continue;
    const decision = { name: path.slice(base.length + 1), path, branch: worktree.branch, head: worktree.head, remove: false };
    decisions.push(decision);
    if (current.has(path)) decision.reason = "the current session's worktree";
    else if (worktree.locked) decision.reason = 'locked';
    else if (worktree.prunable || worktree.bare) decision.reason = 'not a usable worktree';
    else if (!merged.has(worktree.head)) decision.reason = 'no merged pull request ends at its HEAD';
    else if (git(path, '--no-optional-locks', 'status', '--porcelain', '--untracked-files=all') !== '') decision.reason = 'uncommitted or untracked files';
    else {
      busy ??= processDirectories();
      if (busy === null) decision.reason = 'could not list the processes using it';
      else if (busy.some((dir) => inside(dir, path))) decision.reason = 'a process is working in it';
      else decision.remove = true;
    }
  }
  return { decisions };
}

// Removes each worktree the plan marked, without --force, then its branch if
// it still points at the merged commit.
function execute(decisions, root = ROOT) {
  const started = Date.now();
  for (const decision of decisions.filter((d) => d.remove)) {
    if (Date.now() - started > REMOVE_BUDGET_MS) {
      decision.outcome = 'left for the next session start';
    } else if (git(root, 'worktree', 'remove', decision.path) === null) {
      decision.outcome = 'git refused to remove it';
    } else {
      decision.outcome = 'removed';
      if (decision.branch) git(root, 'update-ref', '-d', decision.branch, decision.head);
    }
  }
}

function lowDiskWarning(path) {
  let stats;
  try {
    stats = statfsSync(path);
  } catch {
    return null;
  }
  const freeGb = (stats.bavail * stats.bsize) / 1e9;
  if (freeGb >= MIN_FREE_GB) return null;
  return `Free disk space is ${freeGb.toFixed(1)} GB, under ${MIN_FREE_GB} GB, and a full disk breaks the k3d cluster first. ` +
    'The large caches on this machine are Docker images and build cache, the k3d cluster, node_modules in each worktree, ' +
    'and the Maven local repository. Other sessions share the cluster and the disk, so ask the PO before freeing any of them.';
}

const branchName = (ref) => ref?.replace(/^refs\/heads\//, '');

function main(args) {
  const dryRun = args.includes('--dry-run');
  const hook = args.includes('--hook');
  let sessionCwd;
  if (hook) {
    try {
      sessionCwd = JSON.parse(readFileSync(0, 'utf8'))?.cwd;
    } catch {
      // No payload: the script's own worktree is still the current one.
    }
  }

  const { error, decisions = [] } = plan({ sessionCwd });
  if (!dryRun) execute(decisions);
  const disk = lowDiskWarning(ROOT);

  if (hook) {
    const removed = decisions.filter((d) => d.outcome === 'removed').map((d) => d.name);
    const lines = [];
    if (error) lines.push(`prune-worktrees: ${error}`);
    if (removed.length > 0) lines.push(`prune-worktrees: removed ${removed.length} merged worktree${removed.length === 1 ? '' : 's'}: ${removed.join(', ')}`);
    if (disk) lines.push(`prune-worktrees: ${disk}`);
    if (lines.length === 0) return;
    const output = { systemMessage: lines.join('\n') };
    if (disk) output.hookSpecificOutput = { hookEventName: 'SessionStart', additionalContext: disk };
    process.stdout.write(JSON.stringify(output));
    return;
  }

  if (error) console.log(error);
  for (const d of decisions) {
    const branch = d.branch ? ` (branch ${branchName(d.branch)})` : '';
    if (!d.remove) console.log(`kept ${d.name}: ${d.reason}`);
    else if (dryRun) console.log(`would remove ${d.name}${branch}`);
    else if (d.outcome === 'removed') console.log(`removed ${d.name}${branch}`);
    else console.log(`kept ${d.name}: ${d.outcome}`);
  }
  if (disk) console.log(disk);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    // Never fail the session start.
    console.error(`prune-worktrees: ${error.message}`);
  }
}
