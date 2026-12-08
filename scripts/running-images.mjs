#!/usr/bin/env node
// The images the cluster runs, for the weekly vulnerability scan: each app of
// apps.json with the tag that images.yaml on osaan-dev-images records for it.
//
// Usage: node scripts/running-images.mjs
// Run in a checkout whose `origin` has that branch. Writes the output `matrix`,
// a JSON array of {app, image, tag}, to $GITHUB_OUTPUT, or to stdout without it.
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { APPS } from './apps.mjs';
import { recordedTags } from './changed-apps.mjs';
import { IMAGES_BRANCH, defaultGit } from './record-image-tags.mjs';

export function runningImages({ cwd = '.', remote = 'origin', git = defaultGit } = {}) {
  const tags = recordedTags({ git, cwd, remote });
  const images = APPS.filter((app) => tags[app.name]).map((app) => ({ app: app.name, image: app.image, tag: tags[app.name] }));
  // An empty matrix would be a green run that scanned nothing.
  if (images.length === 0) throw new Error(`${IMAGES_BRANCH} records no image tag`);
  return images;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const outputs = `matrix=${JSON.stringify(runningImages())}\n`;
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, outputs);
    else console.log(outputs);
  } catch (err) {
    console.error(`running-images: ${err.stderr ? `${err.message}\n${err.stderr}` : err.message}`);
    process.exit(1);
  }
}
