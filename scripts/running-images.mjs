#!/usr/bin/env node
import { APPS } from './apps.mjs';
import { recordedTags } from './changed-apps.mjs';
import { writeOutputs } from './lib/github-output.mjs';
import { runMain } from './lib/main-script.mjs';
import { IMAGES_BRANCH } from './record-image-tags.mjs';

export function runningImages({ cwd = '.', remote = 'origin' } = {}) {
  const tags = recordedTags({ cwd, remote });
  const images = APPS.filter((app) => tags[app.name]).map((app) => ({ app: app.name, image: app.image, tag: tags[app.name] }));
  // An empty matrix would be a green run that scanned nothing.
  if (images.length === 0) throw new Error(`${IMAGES_BRANCH} records no image tag`);
  return images;
}

runMain(import.meta.url, 'running-images', () => writeOutputs({ matrix: runningImages() }));
