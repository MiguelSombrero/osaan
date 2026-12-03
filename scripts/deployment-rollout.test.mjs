// A dev rollout must not run two pods of one app at once: each extra pod is a
// second process and sidecar competing for the one node's CPU and memory.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APPS } from './cluster-verify.mjs';
import { renderDeployment } from './render-chart.mjs';

const VALUES = fileURLToPath(new URL('../environments/osaan-dev/values', import.meta.url));
const apps = APPS.map(({ chart, name }) => ({ chart, app: name }));

test('every deployed app has a values file under test, and every values file an app', () => {
  assert.deepEqual(
    readdirSync(VALUES).map((file) => file.replace(/\.yaml$/, '')).sort(),
    apps.map(({ app }) => app).sort(),
  );
});

for (const { chart, app } of apps) {
  test(`${app} stops its old pod before starting the new one`, () => {
    const { spec } = renderDeployment(app, { chart });
    assert.equal(spec.replicas, 1);
    // Not maxSurge: 0, which starts the new pod while the old one is still terminating.
    assert.deepEqual(spec.strategy, { type: 'Recreate' });
  });
}

for (const { chart, app } of [
  { chart: 'osaan-microservice', app: 'employee-service' },
  { chart: 'osaan-ui', app: 'osaan-ui' },
]) {
  test(`${chart} keeps the rolling update when there is more than one replica`, () => {
    const { spec } = renderDeployment(app, { chart, set: ['replicas=2'] });
    assert.equal(spec.strategy, undefined);
  });
}
