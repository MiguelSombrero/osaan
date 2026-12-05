// The UI images are built natively, one architecture per runner of that
// architecture, and tied together under the commit's tag. A leg that built
// linux/arm64 on an x86 runner would still pass CI, only emulated and slow.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseYaml } from './test-support/read-yaml.mjs';

const read = (path) => readFileSync(new URL(`../.github/workflows/${path}`, import.meta.url), 'utf8');
const build = parseYaml(read('build.yml'));
const ui = parseYaml(read('build-ui-image.yml'));

test('each architecture is built on a runner of that architecture, with its own cache', () => {
  const leg = ui.jobs.build;
  assert.deepEqual(leg.strategy.matrix.include, [
    { arch: 'amd64', runner: 'ubuntu-latest' },
    { arch: 'arm64', runner: 'ubuntu-24.04-arm' },
  ]);
  assert.equal(leg['runs-on'], '${{ matrix.runner }}');
  const step = leg.steps.find((s) => s.id === 'build').with;
  assert.equal(step.platforms, 'linux/${{ matrix.arch }}', 'a leg builds only its own architecture');
  for (const cache of [step['cache-from'], step['cache-to']]) {
    assert.match(cache, /scope=\$\{\{ inputs\.app \}\}-\$\{\{ matrix\.arch \}\}/, 'cache of one app and architecture');
  }
  assert.doesNotMatch(read('build-ui-image.yml'), /setup-qemu/);
});

test('every UI image is built by that workflow, and only the commit tag points at its manifest', () => {
  const callers = Object.values(build.jobs).filter((job) => job.uses === './.github/workflows/build-ui-image.yml');
  assert.deepEqual(callers.map((job) => job.with.app).sort(), ['osaan-admin-backend', 'osaan-admin-ui', 'osaan-ui']);
  const create = ui.jobs.publish.steps.find((s) => /imagetools create/.test(s.run ?? '')).run;
  assert.match(create, /-t "\$IMAGE:\$GITHUB_SHA"/);
  assert.equal([...create.matchAll(/\s-t\s/g)].length, 1);
});
