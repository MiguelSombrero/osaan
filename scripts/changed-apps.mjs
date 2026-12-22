#!/usr/bin/env node
// Compares with the recorded commit, not the latest push, so a failed or
// overtaken build is retried by the next run.
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { APPS, APP_NAMES, appNamed, sourcePaths } from './apps.mjs';
import { IMAGES_BRANCH, defaultGit, hasCommit, parseImages } from './record-image-tags.mjs';

// A merge that changes only the e2e tests must start their dev run, and a new
// image tag is what starts one (osaan-dev-test-trigger.yaml). This app builds fastest.
const E2E_CARRIER = 'osaan-admin-backend';
const buildPaths = (app) => [...sourcePaths(appNamed(app)), ...(app === E2E_CARRIER ? ['e2e/', ':(exclude,glob)e2e/**/*.md'] : [])];

// No branch yet: every app is built.
export function recordedTags({ git, cwd, remote }) {
  try {
    git(cwd, ['fetch', '--quiet', remote, `refs/heads/${IMAGES_BRANCH}`]);
  } catch (err) {
    if (/couldn't find remote ref/i.test(err.message + (err.stderr ?? ''))) return {};
    throw err;
  }
  return parseImages(git(cwd, ['show', 'FETCH_HEAD:images.yaml']));
}

export function appsToBuild({ sha, cwd = '.', remote = 'origin', all = false, git = defaultGit }) {
  if (all) return [...APP_NAMES];
  const recorded = recordedTags({ git, cwd, remote });
  return APP_NAMES.filter((app) => {
    const lastChange = git(cwd, ['log', '-1', '--format=%H', sha, '--', ...buildPaths(app)]);
    if (lastChange === '') return false;
    const was = recorded[app];
    if (was === undefined || !hasCommit(git, cwd, remote, was)) return true;
    try {
      git(cwd, ['merge-base', '--is-ancestor', lastChange, was]);
      return false;
    } catch (err) {
      if (err.status !== 1) throw err;
      return true;
    }
  });
}

export function buildMatrix(apps) {
  return APPS.filter((app) => apps.includes(app.name)).map((app) => ({
    app: app.name,
    kind: app.kind,
    image: app.image,
    context: app.source,
    dockerfile: app.dockerfile,
    'test-directory': app.npmTest ? app.source : '',
  }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    const shaAt = args.indexOf('--sha');
    const sha = shaAt === -1 ? undefined : args[shaAt + 1];
    const unknown = args.filter((arg, i) => arg !== '--all' && arg !== '--sha' && i !== shaAt + 1);
    if (!sha || unknown.length > 0) throw new Error('usage: changed-apps.mjs --sha <commit sha> [--all]');
    const apps = appsToBuild({ sha, all: args.includes('--all') });
    console.log(apps.length === 0 ? 'No image to build' : `Building ${apps.join(', ')}`);
    const outputs = `matrix=${JSON.stringify(buildMatrix(apps))}\n`;
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, outputs);
    else console.log(outputs);
  } catch (err) {
    console.error(`changed-apps: ${err.stderr ? `${err.message}\n${err.stderr}` : err.message}`);
    process.exit(1);
  }
}
