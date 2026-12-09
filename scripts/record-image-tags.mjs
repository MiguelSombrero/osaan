#!/usr/bin/env node
// Builds finish in any order: a rejected push re-reads the branch and retries,
// and a tag only moves forward. It never creates the branch; the PO seeds it.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_NAMES } from './apps.mjs';

export const IMAGES_BRANCH = 'osaan-dev-images';
const FILE = 'images.yaml';
const HEADER = [
  `# Written by CI (scripts/record-image-tags.mjs); nothing else commits to ${IMAGES_BRANCH}.`,
  'images:',
];
const COMMIT_SHA = /^[0-9a-f]{40}$/;
const AUTHOR = { GIT_AUTHOR_NAME: 'github-actions[bot]', GIT_AUTHOR_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com' };

// Refuses any other shape, so it never rewrites what it does not understand.
// An app the registry no longer lists is checked like any entry, then left out:
// refusing it would stop every build once an app is removed or renamed.
export function parseImages(text) {
  const lines = text.split('\n').filter((line) => line.trim() !== '' && !line.startsWith('#'));
  if (lines.length === 0) return {};
  if (lines[0] !== 'images:') throw new Error(`${FILE}: expected "images:" first, found "${lines[0]}"`);
  const tags = {};
  for (const line of lines.slice(1)) {
    // Quoted when written: YAML reads a SHA of only digits as a number.
    const entry = line.match(/^ {2}([a-z][a-z0-9-]*): "?([^"\s]+)"?$/);
    if (!entry) throw new Error(`${FILE}: expected '  <app>: "<sha>"', found "${line}"`);
    const [, app, tag] = entry;
    if (app in tags) throw new Error(`${FILE}: "${app}" is listed twice`);
    if (!COMMIT_SHA.test(tag)) throw new Error(`${FILE}: the tag of ${app} is not a full commit SHA: ${tag}`);
    tags[app] = tag;
  }
  return Object.fromEntries(Object.entries(tags).filter(([app]) => APP_NAMES.includes(app)));
}

export function withTags(text, tags) {
  const all = parseImages(text);
  for (const [app, tag] of Object.entries(tags)) {
    if (!APP_NAMES.includes(app)) throw new Error(`unknown app "${app}"; known: ${APP_NAMES.join(', ')}`);
    if (!COMMIT_SHA.test(tag)) throw new Error(`the tag of ${app} is not a full commit SHA: ${tag}`);
    all[app] = tag;
  }
  const lines = APP_NAMES.filter((app) => app in all).map((app) => `  ${app}: "${all[app]}"`);
  return `${[...HEADER, ...lines].join('\n')}\n`;
}

// One marker file per pushed app; `dir` does not exist when no leg ran.
export function pushedApps(dir) {
  if (!existsSync(dir)) return [];
  const found = readdirSync(dir);
  for (const app of found) {
    if (!APP_NAMES.includes(app)) throw new Error(`unknown app "${app}" in ${dir}; known: ${APP_NAMES.join(', ')}`);
  }
  return APP_NAMES.filter((app) => found.includes(app));
}

export const defaultGit = (cwd, args, { env, input } = {}) =>
  execFileSync('git', args, { cwd, env: { ...process.env, ...env }, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();

// Fetches the commit when the checkout predates it.
export function hasCommit(git, cwd, remote, commit) {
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

// A recorded commit that is gone cannot be compared, so it is replaced.
function newerOnly({ git, cwd, remote, recorded, tags }) {
  const forward = {};
  const kept = {};
  for (const [app, tag] of Object.entries(tags)) {
    const was = recorded[app];
    if (was === undefined || was === tag || !hasCommit(git, cwd, remote, was)) {
      forward[app] = tag;
      continue;
    }
    if (!hasCommit(git, cwd, remote, tag)) throw new Error(`${tag} is not a commit of this repository, so it cannot be compared with ${app}'s recorded ${was}`);
    try {
      git(cwd, ['merge-base', '--is-ancestor', was, tag]);
      forward[app] = tag;
    } catch (err) {
      if (err.status !== 1) throw err;
      kept[app] = was;
    }
  }
  return { forward, kept };
}

// `beforePush` lets a test land another build between commit and push.
export function recordImageTags({
  tags,
  cwd = '.',
  remote = 'origin',
  branch = IMAGES_BRANCH,
  attempts = 5,
  beforePush = () => {},
  git = defaultGit,
}) {
  // Check the tags before touching the network.
  withTags('', tags);
  const scratch = mkdtempSync(join(tmpdir(), 'record-image-tags-'));
  try {
    const env = { ...AUTHOR, GIT_COMMITTER_NAME: AUTHOR.GIT_AUTHOR_NAME, GIT_COMMITTER_EMAIL: AUTHOR.GIT_AUTHOR_EMAIL, GIT_INDEX_FILE: join(scratch, 'index') };
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        git(cwd, ['fetch', '--quiet', remote, `refs/heads/${branch}`]);
      } catch (err) {
        if (/couldn't find remote ref/i.test(err.message + (err.stderr ?? ''))) {
          throw new Error(`${branch} does not exist on ${remote}; the product owner seeds it before CI can record tags`);
        }
        throw err;
      }
      const tip = git(cwd, ['rev-parse', 'FETCH_HEAD']);
      const current = git(cwd, ['show', `${tip}:${FILE}`]);
      const { forward, kept } = newerOnly({ git, cwd, remote, recorded: parseImages(current), tags });
      const next = withTags(current, forward);
      if (next.trimEnd() === current.trimEnd()) return { pushed: false, commit: tip, attempts: attempt, kept };

      // Plumbing, so the checkout is left as it is.
      rmSync(env.GIT_INDEX_FILE, { force: true });
      git(cwd, ['read-tree', tip], { env });
      writeFileSync(join(scratch, FILE), next);
      const blob = git(cwd, ['hash-object', '-w', join(scratch, FILE)]);
      git(cwd, ['update-index', '--add', '--cacheinfo', `100644,${blob},${FILE}`], { env });
      const tree = git(cwd, ['write-tree'], { env });
      const message = `Record ${Object.entries(forward).map(([app, tag]) => `${app} ${tag.slice(0, 7)}`).join(', ')}`;
      const commit = git(cwd, ['commit-tree', tree, '-p', tip, '-m', message], { env });

      beforePush(attempt);
      try {
        // A plain push: a branch that moved since the fetch rejects it.
        git(cwd, ['push', '--quiet', remote, `${commit}:refs/heads/${branch}`]);
        return { pushed: true, commit, attempts: attempt, kept };
      } catch (err) {
        if (!/rejected|non-fast-forward|fetch first|cannot lock ref|failed to update ref/i.test(`${err.message}\n${err.stderr ?? ''}`)) throw err;
      }
    }
    throw new Error(`could not push ${branch} after ${attempts} attempts: another build kept changing it`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function parseArgs(argv) {
  const options = { sha: null, pushed: null, apps: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--sha') options.sha = argv[++i] ?? null;
    else if (argv[i] === '--pushed') options.pushed = argv[++i] ?? null;
    else if (argv[i].startsWith('--')) throw new Error(`unknown argument "${argv[i]}"`);
    else options.apps.push(argv[i]);
  }
  if (!options.sha) throw new Error('--sha <commit sha> is required');
  if (options.apps.length === 0 && options.pushed === null) throw new Error('name at least one app, or the directory of pushed markers with --pushed');
  return options;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const apps = [...options.apps, ...(options.pushed === null ? [] : pushedApps(options.pushed))];
    if (apps.length === 0) {
      console.log('no image to record');
    } else {
      const { sha } = options;
      const result = recordImageTags({ tags: Object.fromEntries(apps.map((app) => [app, sha])) });
      for (const [app, tag] of Object.entries(result.kept)) console.log(`keeping ${app} at ${tag}, which is newer than ${sha.slice(0, 7)}`);
      const moved = apps.filter((app) => !(app in result.kept));
      console.log(
        result.pushed
          ? `recorded ${sha} for ${moved.join(', ')} on ${IMAGES_BRANCH} (${result.commit.slice(0, 7)}, attempt ${result.attempts})`
          : `${IMAGES_BRANCH} needs no change for ${apps.join(', ')}`,
      );
    }
  } catch (err) {
    console.error(`record-image-tags: ${err.stderr ? `${err.message}\n${err.stderr}` : err.message}`);
    process.exit(1);
  }
}
