#!/usr/bin/env node
// Records which commit each Osaan image was built from. CI runs this after it
// pushes images: it commits the commit-SHA tags to images.yaml on the
// osaan-dev-images branch, which holds that file and nothing else, and the
// ArgoCD applications read the tags from there (charts and values come from
// dev).
//
// The commit is made with git plumbing on top of the branch's tip, so the
// checkout it runs in is left as it is, and it is pushed without force. When
// another build's tag landed first the push is rejected, and the script reads
// the branch again and applies its change on top of that one, so every
// build's tag lands whichever order they finish in. A tag only moves forward:
// builds finish in any order, so one for an older commit that finishes last
// finds a newer commit recorded and leaves it. It never creates the branch:
// the product owner seeds it (see the task 02 pull request).
//
// Usage: node scripts/record-image-tags.mjs --sha <commit sha> [--pushed <dir>] [<app>...]
// The apps are ArgoCD application names, named on the command line or, with
// --pushed, by the marker files the build legs left in <dir>: one empty file
// per image a leg pushed, so a leg that failed leaves out its app only. Run it
// in a checkout of dev with its full history, whose `origin` can push to the
// branch.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const IMAGES_BRANCH = 'osaan-dev-images';
const FILE = 'images.yaml';
// The ArgoCD application names; each Application's chart reads images.<name>.
export const IMAGE_APPS = [
  'employee-service',
  'skill-catalog-service',
  'competence-profile-service',
  'competence-matching-service',
  'osaan-ui',
  'osaan-admin-ui',
  'osaan-admin-backend',
];
const HEADER = [
  '# The image tag each Osaan application runs: the commit its image was built from.',
  `# CI writes this file with scripts/record-image-tags.mjs; nothing else commits to`,
  `# the ${IMAGES_BRANCH} branch, and the ArgoCD applications read it from here.`,
  'images:',
];
const COMMIT_SHA = /^[0-9a-f]{40}$/;
const AUTHOR = { GIT_AUTHOR_NAME: 'github-actions[bot]', GIT_AUTHOR_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com' };

// The tags of an images.yaml, by app. Refuses a file that is not the shape
// this script writes, so that it never rewrites what it does not understand.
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
    if (!IMAGE_APPS.includes(app)) throw new Error(`${FILE}: unknown app "${app}"`);
    if (app in tags) throw new Error(`${FILE}: "${app}" is listed twice`);
    if (!COMMIT_SHA.test(tag)) throw new Error(`${FILE}: the tag of ${app} is not a full commit SHA: ${tag}`);
    tags[app] = tag;
  }
  return tags;
}

// The file's text with the given apps' tags set and every other tag as it was.
export function withTags(text, tags) {
  const all = parseImages(text);
  for (const [app, tag] of Object.entries(tags)) {
    if (!IMAGE_APPS.includes(app)) throw new Error(`unknown app "${app}"; known: ${IMAGE_APPS.join(', ')}`);
    if (!COMMIT_SHA.test(tag)) throw new Error(`the tag of ${app} is not a full commit SHA: ${tag}`);
    all[app] = tag;
  }
  const lines = IMAGE_APPS.filter((app) => app in all).map((app) => `  ${app}: "${all[app]}"`);
  return `${[...HEADER, ...lines].join('\n')}\n`;
}

// The apps whose images the build legs pushed: one marker file per app in
// `dir`, which does not exist when no leg ran. In the order of IMAGE_APPS.
export function pushedApps(dir) {
  if (!existsSync(dir)) return [];
  const found = readdirSync(dir);
  for (const app of found) {
    if (!IMAGE_APPS.includes(app)) throw new Error(`unknown app "${app}" in ${dir}; known: ${IMAGE_APPS.join(', ')}`);
  }
  return IMAGE_APPS.filter((app) => found.includes(app));
}

export const defaultGit = (cwd, args, { env, input } = {}) =>
  execFileSync('git', args, { cwd, env: { ...process.env, ...env }, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();

// Whether the repository has the commit, fetching it from the remote when the
// checkout was made before it landed.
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

// Splits `tags` into those that move the recorded tag forward and those that
// would move it back, which stay as recorded. A tag replaces another only when
// its commit descends from the recorded one. A recorded commit that is gone
// from the repository cannot be compared and is replaced.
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

// Commits `tags` on top of the branch and pushes; `kept` in the result names
// the apps left at a newer commit. `beforePush` runs between
// building the commit and pushing it, for tests that need another build to
// land at that moment.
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

      // A commit with a tree of its own: the branch's files, with images.yaml replaced.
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
