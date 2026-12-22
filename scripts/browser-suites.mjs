#!/usr/bin/env node
// Prints the matrix of browser test jobs a pull request needs: node scripts/browser-suites.mjs <base>
import { fileURLToPath } from 'node:url';
import { DEPLOYED_SERVICE_APPS, appNamed, sourcePaths } from './apps.mjs';
import { baseExists, changedFiles } from './verify.mjs';

const sources = (...names) => names.flatMap((name) => sourcePaths(appNamed(name)));

// `make preview` starts these apps for each suite. A shard is a runner with a stack of its own,
// so the sign-in limit, which allows one Playwright worker, does not slow the others.
const SUITES = [
  { app: 'osaan-ui', shards: 4, paths: sources('osaan-ui', ...DEPLOYED_SERVICE_APPS.map(({ name }) => name)) },
  { app: 'osaan-admin-ui', shards: 1, paths: sources('osaan-admin-ui', 'osaan-admin-backend', 'skill-catalog-service') },
];

const SHARED_PATHS = [
  'e2e/',
  'docker-compose.yaml',
  'keycloak/',
  // What runs the suites.
  '.github/workflows/verify.yml',
  '.node-version',
  'Makefile',
  'apps.json',
  'scripts/browser-suites.mjs',
  'scripts/preview.mjs',
];

const matches = (file, paths) => paths.some((path) => file === path || (path.endsWith('/') && file.startsWith(path)));

const jobs = ({ app, shards }) => Array.from({ length: shards }, (_, i) => ({ app, shard: `${i + 1}/${shards}` }));

export function selectSuites(files) {
  const relevant = files.filter((file) => !file.endsWith('.md'));
  return SUITES.filter(({ paths }) => relevant.some((file) => matches(file, [...paths, ...SHARED_PATHS]))).flatMap(jobs);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const base = process.argv[2];
  if (!base) {
    console.error('usage: node scripts/browser-suites.mjs <base>');
    process.exit(2);
  }
  // Without a usable base every suite runs.
  console.log(JSON.stringify(baseExists(base) ? selectSuites(changedFiles(base)) : SUITES.flatMap(jobs)));
}
