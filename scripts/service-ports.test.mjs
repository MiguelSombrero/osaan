// The microservices' management port (actuator) answers on the pod's IP only:
// kubelet probes and Prometheus's annotation scrape reach the pod directly, so
// a Service that published it would hand the actuator to every pod in the
// cluster.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SERVICES, renderService } from './render-chart.mjs';

for (const app of SERVICES) {
  test(`${app}'s Service publishes the application port only`, () => {
    const { spec } = renderService(app);
    assert.deepEqual(spec.ports.map((port) => port.name), ['http']);
  });
}
