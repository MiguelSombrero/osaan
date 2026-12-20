// Locks that keep two local commands from changing the same Maven output or the
// same k3d cluster. A lock is a file under the user's `.osaan` directory, outside
// every checkout, so a Maven `clean` cannot remove it. One lock covers the cluster
// for the whole machine; one covers each worktree's Maven build.
//
// A busy lock fails at once, naming its owner: the caller does other work and
// tries again. A lock whose owner is gone is taken over, except the cluster's
// when the owner left the cluster changed: only `make cluster-reset` takes that one.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { linkSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GUARD_STALE_MS = 10_000;

// The environment variable lets a test keep its locks apart from the real ones.
export const lockDir = () => process.env.OSAAN_LOCK_DIR ?? join(homedir(), '.osaan', 'locks');

export class LockBusy extends Error {
  constructor(message, owner) {
    super(message);
    this.owner = owner;
  }
}

// With the pid, tells a process from a later one that was given the same pid.
export function processStart(pid) {
  try {
    return execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' },
    }).trim();
  } catch {
    return null;
  }
}

// Where that cannot be told, the owner counts as alive and the lock stays held.
export function ownerIsDead({ pid, startedAt }) {
  try {
    process.kill(pid, 0);
  } catch (err) {
    if (err.code === 'ESRCH') return true;
    if (err.code !== 'EPERM') throw err;
  }
  const now = processStart(pid);
  return startedAt !== null && now !== null && now !== startedAt;
}

function branchOf(root) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
    return branch === 'HEAD' ? `detached commit ${git('rev-parse', '--short', 'HEAD')}` : `branch ${branch}`;
  } catch {
    return 'an unknown branch';
  }
}

const who = (owner) => `"${owner.command}" on ${owner.branch} (pid ${owner.pid})`;

function busy(resource, owner) {
  return new LockBusy(`${resource} is in use by ${who(owner)}. Nothing was started: do other work and try again when it finishes.`, owner);
}

function staleChanged(resource, owner) {
  return new LockBusy(
    `${resource} was left changed by ${who(owner)}, which is no longer running. Nothing was started: run make cluster-reset to restore it.`,
    owner,
  );
}

function readOwner(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw new Error(`cannot read the lock ${file}: ${err.message}; remove it if no command is running`);
  }
}

// Written whole before it appears under its name, so that nobody reads half of it.
function create(file, owner) {
  const temporary = `${file}.${owner.token}`;
  writeFileSync(temporary, JSON.stringify(owner));
  try {
    linkSync(temporary, file);
    return true;
  } catch (err) {
    if (err.code === 'EEXIST') return false;
    throw err;
  } finally {
    rmSync(temporary, { force: true });
  }
}

// Two takeovers of one dead owner must not remove each other's new lock.
function removeStale(file, stale, resource) {
  const guard = `${file}.takeover`;
  for (;;) {
    try {
      writeFileSync(guard, String(process.pid), { flag: 'wx' });
      break;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      let age = 0;
      try {
        age = Date.now() - statSync(guard).mtimeMs;
      } catch {
        continue;
      }
      if (age < GUARD_STALE_MS) throw busy(resource, stale);
      rmSync(guard, { force: true });
    }
  }
  try {
    if (readOwner(file)?.token === stale.token) rmSync(file, { force: true });
  } finally {
    rmSync(guard, { force: true });
  }
}

function claim({ resource, file, takeOver, owner }) {
  for (;;) {
    if (create(file, owner)) return;
    const existing = readOwner(file);
    if (!existing) continue;
    if (!ownerIsDead(existing)) throw busy(resource, existing);
    if (existing.changed && !takeOver) throw staleChanged(resource, existing);
    removeStale(file, existing, resource);
  }
}

// All of the locks asked for or none: a failed claim drops the ones already held.
// `takeOver` is for `make cluster-reset`, which restores what a dead owner left.
export function acquire({ command, cluster = false, maven = false, root = ROOT, takeOver = false }) {
  const base = { command, pid: process.pid, startedAt: processStart(process.pid), branch: branchOf(root), changed: false };
  const dir = lockDir();
  mkdirSync(dir, { recursive: true });
  const wanted = [];
  if (cluster) wanted.push({ kind: 'cluster', resource: 'the k3d cluster osaan-dev', file: join(dir, 'cluster.lock') });
  if (maven) {
    const worktree = realpathSync(root);
    const key = createHash('sha256').update(worktree).digest('hex').slice(0, 16);
    wanted.push({ kind: 'maven', resource: `the Maven build of ${worktree}`, file: join(dir, `maven-${key}.lock`) });
  }
  const held = [];
  try {
    for (const lock of wanted) {
      const owner = { ...base, resource: lock.kind, token: randomBytes(8).toString('hex') };
      claim({ ...lock, takeOver, owner });
      held.push({ ...lock, owner });
    }
  } catch (err) {
    for (const lock of held) drop(lock);
    throw err;
  }
  const clusterLock = held.find((lock) => lock.kind === 'cluster');
  return {
    // Before the first change a dead owner could not undo by itself.
    markChanged() {
      if (!clusterLock) return;
      clusterLock.owner.changed = true;
      const temporary = `${clusterLock.file}.${clusterLock.owner.token}`;
      writeFileSync(temporary, JSON.stringify(clusterLock.owner));
      renameSync(temporary, clusterLock.file);
    },
    // A cluster that was not restored stays claimed by this, then dead, process.
    release({ restored = true } = {}) {
      if (!restored && clusterLock) this.markChanged();
      for (const lock of held) if (restored || lock.kind !== 'cluster') drop(lock);
    },
  };
}

function drop({ file, owner }) {
  try {
    if (readOwner(file)?.token === owner.token) rmSync(file, { force: true });
  } catch {
    // Nothing left to release.
  }
}
