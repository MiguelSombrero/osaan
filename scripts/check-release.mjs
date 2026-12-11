#!/usr/bin/env node
// Part of `make verify`, selected only when environments/osaan-staging/release.yaml
// changes (the `release` component of verify.mjs): a promotion or a rollback names a
// version tag and seven digests, and a wrong one would show only as a ComparisonError
// or an ImagePullBackOff in the cluster after the merge.
//
// The tag is looked up in the remote with git. Each digest is an anonymous registry
// HEAD, which does not count against Docker Hub's pull limit.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { APP_NAMES } from './apps.mjs';
import { RELEASE_FILE, hubRegistry, parseRelease } from './release.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const run = promisify(execFile);

// Staging's Applications read dev's values first, so this is the repository they pull from.
export function releaseRepositories(root = ROOT) {
  return Object.fromEntries(
    APP_NAMES.map((app) => {
      const values = readFileSync(join(root, `environments/osaan-dev/values/${app}.yaml`), 'utf8');
      // Line by line: a regular expression over the whole block backtracks badly on a long one.
      const lines = values.split('\n');
      let repository;
      for (let i = lines.indexOf('image:') + 1; i > 0 && /^[ \t]/.test(lines[i] ?? '') && !repository; i++) {
        repository = lines[i].match(/^[ \t]+repository: *(\S+)/)?.[1];
      }
      if (!repository) throw new Error(`environments/osaan-dev/values/${app}.yaml names no image.repository`);
      return [app, repository];
    }),
  );
}

// ls-remote needs no fetched tags, which a CI checkout does not have.
export async function remoteTagExists(name, { cwd = ROOT, remote = 'origin' } = {}) {
  const { stdout } = await run('git', ['ls-remote', '--tags', '--exit-code', remote, `refs/tags/${name}`], { cwd }).catch((error) => {
    if (error.code === 2) return { stdout: '' };
    throw error;
  });
  return stdout.trim() !== '';
}

// Every problem, so one run shows all of them. A registry or remote that cannot
// answer throws: unchecked is not good.
export async function releaseProblems({ text, repositories, tagExists, registry }) {
  let release;
  try {
    release = parseRelease(text);
  } catch (error) {
    return [error.message];
  }
  const problems = [];
  if (!(await tagExists(release.version))) problems.push(`${RELEASE_FILE}: ${release.version} is not a tag of this repository`);
  const missing = await Promise.all(
    APP_NAMES.map(async (app) => {
      const digest = release.digests[app];
      const found = await registry.digest(repositories[app], digest);
      return found === digest ? null : `${RELEASE_FILE}: ${app} ${digest} is not in the registry (${repositories[app]})`;
    }),
  );
  return [...problems, ...missing.filter(Boolean)];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const problems = await releaseProblems({
      text: readFileSync(join(ROOT, RELEASE_FILE), 'utf8'),
      repositories: releaseRepositories(),
      tagExists: remoteTagExists,
      registry: hubRegistry(),
    });
    for (const problem of problems) console.error(problem);
    if (problems.length > 0) process.exit(1);
    console.log('release: the version tag and every image digest exist');
  } catch (error) {
    console.error(`release: could not check ${RELEASE_FILE}: ${error.message}`);
    process.exit(1);
  }
}
