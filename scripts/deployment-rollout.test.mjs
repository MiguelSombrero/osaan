// A dev rollout must not run two pods of one app at once: each extra pod is a
// second process and sidecar competing for the one node's CPU and memory.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEPLOYED_APP_NAMES } from './apps.mjs';
import { renderDeployment } from './render-chart.mjs';

for (const app of DEPLOYED_APP_NAMES) {
  test(`${app} stops its old pod before starting the new one`, () => {
    const { spec } = renderDeployment(app);
    assert.equal(spec.replicas, 1);
    // Not maxSurge: 0, which starts the new pod while the old one is still terminating.
    assert.deepEqual(spec.strategy, { type: 'Recreate' });
  });
}

test('the chart keeps the rolling update when there is more than one replica', () => {
  const { spec } = renderDeployment('employee-service', { set: ['replicas=2'] });
  assert.equal(spec.strategy, undefined);
});
