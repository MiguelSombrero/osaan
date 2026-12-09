// A Service publishing the management port would hand the actuator to every pod.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SERVICES, renderService } from './render-chart.mjs';

for (const app of SERVICES) {
  test(`${app}'s Service publishes the application port only`, () => {
    const { spec } = renderService(app);
    assert.deepEqual(spec.ports.map((port) => port.name), ['http']);
  });
}
