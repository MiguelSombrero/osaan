// A dev rollout must not run two pods of one app at once: each extra pod is a
// second process and sidecar competing for the one node's CPU and memory.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { APPS } from './cluster-verify.mjs';
import { chartDir, renderDeployment } from './render-chart.mjs';

const CHARTS = ['osaan-microservice', 'osaan-ui'];
const apps = CHARTS.flatMap((chart) =>
  readdirSync(join(chartDir(chart), 'values')).map((file) => ({ chart, app: file.replace(/\.yaml$/, '') })),
);

test('every deployed app has a values file under test', () => {
  const names = (list) => list.map(({ chart, app, name }) => `${chart}/${app ?? name}`).sort();
  assert.deepEqual(names(apps), names(APPS));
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
