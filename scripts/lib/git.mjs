import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const run = (cwd, args, { env, input } = {}) =>
  execFileSync('git', args, { cwd, env: { ...process.env, ...env }, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });

export const git = (cwd, args, options) => run(cwd, args, options).trim();

// The paths a command such as `diff --name-only` prints. Without -z git quotes a path that is
// not ASCII ("p\303\244\303\244sy.yaml"), which then names no file and matches no rule.
export const gitPaths = (cwd, [command, ...args]) => run(cwd, [command, '-z', ...args]).split('\0').filter(Boolean);

// Tracked and new files that exist, without the ignored ones, under `paths` when given.
export const repositoryFiles = (root, ...paths) =>
  [...new Set(gitPaths(root, ['ls-files', '--cached', '--others', '--exclude-standard', '--', ...paths]))].filter((file) => existsSync(join(root, file)));

// Fetches `ref` and returns its commit, or null when the remote has no such ref.
export function fetchRef(cwd, remote, ref) {
  try {
    git(cwd, ['fetch', '--quiet', remote, ref]);
  } catch (err) {
    if (/couldn't find remote ref/i.test(err.message)) return null;
    throw err;
  }
  return git(cwd, ['rev-parse', 'FETCH_HEAD']);
}

// Fetches the commit when the checkout predates it.
export function hasCommit(cwd, remote, commit) {
  const has = () => {
    try {
      git(cwd, ['cat-file', '-e', `${commit}^{commit}`]);
      return true;
    } catch {
      return false;
    }
  };
  if (has()) return true;
  try {
    git(cwd, ['fetch', '--quiet', remote, commit]);
  } catch {
    return false;
  }
  return has();
}

export function isAncestor(cwd, older, newer) {
  try {
    git(cwd, ['merge-base', '--is-ancestor', older, newer]);
    return true;
  } catch (err) {
    if (err.status !== 1) throw err;
    return false;
  }
}
