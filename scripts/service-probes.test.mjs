import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderDeployment, SERVICES } from './render-chart.mjs';

for (const service of SERVICES) {
  test(`${service} allows a two-minute startup and keeps steady-state liveness`, () => {
    const deployment = renderDeployment(service);
    assert.equal(deployment.kind, 'Deployment');
    const container = deployment.spec.template.spec.containers.find(({ name }) => name === service);
    assert.ok(container, 'the service container must be present');

    const endpoint = { path: '/actuator/health/liveness', port: 4004 };
    const { startupProbe, livenessProbe, resources } = container;
    assert.ok(startupProbe, 'the service container must have a startup probe');
    assert.deepEqual(startupProbe.httpGet, endpoint);
    assert.equal(startupProbe.initialDelaySeconds ?? 0, 0);
    assert.equal(startupProbe.timeoutSeconds, 2);
    assert.ok(Number.isInteger(startupProbe.periodSeconds) && startupProbe.periodSeconds > 0);
    assert.ok(Number.isInteger(startupProbe.failureThreshold) && startupProbe.failureThreshold > 0);
    assert.equal(startupProbe.periodSeconds * startupProbe.failureThreshold, 120);
    assert.deepEqual(livenessProbe, {
      httpGet: endpoint,
      initialDelaySeconds: 30,
      periodSeconds: 10,
      timeoutSeconds: 2,
      failureThreshold: 3,
    });
    assert.equal(resources.limits.cpu, '500m');
  });
}
