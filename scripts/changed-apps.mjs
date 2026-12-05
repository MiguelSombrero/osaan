#!/usr/bin/env node
// Decides which Osaan images CI builds. An app is built when its last change
// on dev is not yet in the commit recorded for it on osaan-dev-images, rather
// than when the latest push touched it: a build that failed, or that a newer
// build overtook, is then built again by the next run on dev whatever that
// run changed (see record-image-tags.mjs for what the record holds).
//
// Usage: node scripts/changed-apps.mjs --sha <commit sha> [--all]
// Run in a checkout of dev with its full history, whose `origin` has the
// osaan-dev-images branch. Writes the changed_services (a JSON array),
// admin_backend_changed, admin_frontend_changed and osaan_ui_changed outputs
// to $GITHUB_OUTPUT, or to stdout without it. --all builds every app, for a
// manual run.
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { IMAGES_BRANCH, IMAGE_APPS, defaultGit, hasCommit, parseImages } from './record-image-tags.mjs';

const SERVICES = ['competence-matching-service', 'competence-profile-service', 'employee-service', 'skill-catalog-service'];
// What goes into each image, as git pathspecs.
const SERVICE_SHARED = ['microservices/osaan-core/', 'microservices/Dockerfile', 'microservices/pom.xml', 'microservices/mvnw', 'microservices/mvnw.cmd', 'microservices/.mvn/'];
export const APP_PATHS = {
  ...Object.fromEntries(SERVICES.map((service) => [service, [`microservices/${service}/`, ...SERVICE_SHARED]])),
  'osaan-admin-backend': ['ui/osaan-admin-ui/backend/'],
  'osaan-admin-ui': ['ui/osaan-admin-ui/frontend/'],
  'osaan-ui': ['ui/osaan-ui/'],
};

// The tags on the images branch; none when the branch does not exist yet, so
// that every app is then built.
function recordedTags({ git, cwd, remote }) {
  try {
    git(cwd, ['fetch', '--quiet', remote, `refs/heads/${IMAGES_BRANCH}`]);
  } catch (err) {
    if (/couldn't find remote ref/i.test(err.message + (err.stderr ?? ''))) return {};
    throw err;
  }
  return parseImages(git(cwd, ['show', 'FETCH_HEAD:images.yaml']));
}

// The apps whose last change up to `sha` is not in their recorded commit.
export function appsToBuild({ sha, cwd = '.', remote = 'origin', all = false, git = defaultGit }) {
  if (all) return [...IMAGE_APPS];
  const recorded = recordedTags({ git, cwd, remote });
  return IMAGE_APPS.filter((app) => {
    const lastChange = git(cwd, ['log', '-1', '--format=%H', sha, '--', ...APP_PATHS[app]]);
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

// The job outputs the workflow's build jobs read.
export function githubOutputs(apps) {
  return [
    `changed_services=${JSON.stringify(SERVICES.filter((app) => apps.includes(app)))}`,
    `admin_backend_changed=${apps.includes('osaan-admin-backend')}`,
    `admin_frontend_changed=${apps.includes('osaan-admin-ui')}`,
    `osaan_ui_changed=${apps.includes('osaan-ui')}`,
    '',
  ].join('\n');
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
    const outputs = githubOutputs(apps);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, outputs);
    else console.log(outputs);
  } catch (err) {
    console.error(`changed-apps: ${err.stderr ? `${err.message}\n${err.stderr}` : err.message}`);
    process.exit(1);
  }
}
