// The UI images are built natively, one architecture per runner of that
// architecture, and tied together under the commit's tag. A leg that built
// linux/arm64 on an x86 runner would still pass CI, only emulated and slow.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildMatrix } from './changed-apps.mjs';
import { parseYaml } from './test-support/read-yaml.mjs';

const read = (path) => readFileSync(new URL(`../.github/workflows/${path}`, import.meta.url), 'utf8');
const build = parseYaml(read('build.yml'));
const image = parseYaml(read('build-image.yml'));

test('each architecture is built on a runner of that architecture, with its own cache', () => {
  const leg = image.jobs.build;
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
  assert.doesNotMatch(read('build-image.yml'), /setup-qemu/);
});

test('every image is built by that workflow, and only the commit tag points at a UI manifest', () => {
  const callers = Object.values(build.jobs).filter((job) => job.uses);
  assert.deepEqual(callers.map((job) => job.uses), ['./.github/workflows/build-image.yml']);
  // Every input of the called workflow comes from the registry's matrix.
  // YAML 1.1, which Helm parses, reads the key `on` as true.
  const inputs = Object.keys(image.true.workflow_call.inputs);
  const [entry] = buildMatrix(['osaan-ui']);
  assert.deepEqual(Object.keys(entry).sort(), [...inputs].sort());
  assert.deepEqual(callers[0].with, Object.fromEntries(inputs.map((input) => [input, `\${{ matrix.image.${input} }}`])));
  const create = image.jobs.publish.steps.find((s) => /imagetools create/.test(s.run ?? '')).run;
  assert.match(create, /-t "\$IMAGE:\$GITHUB_SHA"/);
  assert.equal([...create.matchAll(/\s-t\s/g)].length, 1);
});
