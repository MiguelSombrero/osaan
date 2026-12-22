#!/usr/bin/env node
// Compares with the recorded commit, not the latest push, so a failed or
// overtaken build is retried by the next run.
import { parseArgs } from 'node:util';
import { APPS, APP_NAMES, appNamed, sourcePaths } from './apps.mjs';
import { fetchRef, git, hasCommit, isAncestor } from './lib/git.mjs';
import { writeOutputs } from './lib/github-output.mjs';
import { runMain } from './lib/main-script.mjs';
import { IMAGES_BRANCH, parseImages } from './record-image-tags.mjs';

// A merge that changes only the e2e tests must start their dev run, and a new
// image tag is what starts one (osaan-dev-test-trigger.yaml). This app builds fastest.
const E2E_CARRIER = 'osaan-admin-backend';
const buildPaths = (app) => [...sourcePaths(appNamed(app)), ...(app === E2E_CARRIER ? ['e2e/', ':(exclude,glob)e2e/**/*.md'] : [])];

// No branch yet: every app is built.
export function recordedTags({ cwd, remote }) {
  const tip = fetchRef(cwd, remote, `refs/heads/${IMAGES_BRANCH}`);
  return tip === null ? {} : parseImages(git(cwd, ['show', `${tip}:images.yaml`]));
}

export function appsToBuild({ sha, cwd = '.', remote = 'origin', all = false }) {
  if (all) return [...APP_NAMES];
  const recorded = recordedTags({ cwd, remote });
  return APP_NAMES.filter((app) => {
    const lastChange = git(cwd, ['log', '-1', '--format=%H', sha, '--', ...buildPaths(app)]);
    if (lastChange === '') return false;
    const was = recorded[app];
    return was === undefined || !hasCommit(cwd, remote, was) || !isAncestor(cwd, lastChange, was);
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

runMain(import.meta.url, 'changed-apps', (argv) => {
  const { values: { sha, all } } = parseArgs({ args: argv, options: { sha: { type: 'string' }, all: { type: 'boolean' } } });
  if (!sha) throw new Error('usage: changed-apps.mjs --sha <commit sha> [--all]');
  const apps = appsToBuild({ sha, all });
  console.log(apps.length === 0 ? 'No image to build' : `Building ${apps.join(', ')}`);
  writeOutputs({ matrix: buildMatrix(apps) });
});
