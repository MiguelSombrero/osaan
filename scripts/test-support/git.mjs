// Git for the tests that need real repositories. Importing this isolates git for the whole
// test file, the scripts it runs included: the host's configuration (signing, hooks) and the
// repository a git hook names in GIT_DIR would otherwise reach the throwaway repositories.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after } from 'node:test';

for (const name of execFileSync('git', ['rev-parse', '--local-env-vars'], { encoding: 'utf8' }).trim().split('\n')) delete process.env[name];
Object.assign(process.env, {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
});

const run = (cwd, args, input) => execFileSync('git', args, { cwd, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
export const git = (cwd, ...args) => run(cwd, args);

// A directory removed after the file's tests, and `path(name)` for a new path in it.
export function scratchDirectory(prefix) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), `${prefix}-`)));
  let count = 0;
  after(() => rmSync(dir, { recursive: true, force: true }));
  return { dir, path: (name) => join(dir, `${name}-${++count}`) };
}

// A bare "GitHub" whose default branch is dev.
export function bareRepository(dir) {
  git('.', 'init', '--quiet', '--bare', '--initial-branch=dev', dir);
  return dir;
}

export function clone(remote, dir, ...options) {
  git('.', 'clone', '--quiet', ...options, remote, dir);
  return dir;
}

const data = (text) => `data ${Buffer.byteLength(text)}\n${text}\n`;

// Commits straight to `branch` of a repository, in one git process where a clone, commits and a
// push take many, and returns the new SHAs. Each commit is { files: { path: text }, message, only };
// `only` drops every other file. The first commit follows `parent`: a SHA, or null for a new branch.
export function commitTo(repository, branch, commits, { parent = git(repository, 'rev-parse', `refs/heads/${branch}`) } = {}) {
  const stream = commits.map(({ files = {}, message = 'change', only = false }, i) => [
    `commit refs/heads/${branch}\nmark :${i + 1}\ncommitter Test <test@example.com> ${Math.floor(Date.now() / 1000)} +0000\n${data(message)}`,
    i === 0 && parent !== null ? `from ${parent}\n` : '',
    only ? 'deleteall\n' : '',
    ...Object.entries(files).map(([path, text]) => `M 100644 inline ${path}\n${data(text)}`),
  ].join(''));
  const marks = commits.map((_, i) => `get-mark :${i + 1}\n`);
  return run(repository, ['fast-import', '--quiet'], [...stream, ...marks].join('')).split('\n');
}
