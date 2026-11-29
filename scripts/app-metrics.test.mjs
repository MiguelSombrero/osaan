import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderDeployment, SERVICES } from './render-chart.mjs';

function scrapeAnnotations({ annotations = {} }) {
  return Object.fromEntries(Object.entries(annotations).filter(([key]) => key.startsWith('prometheus.io/')));
}

const apps = [
  ...SERVICES.map((app) => ({ app, chart: 'osaan-microservice', port: '4004', path: '/actuator/prometheus' })),
  { app: 'osaan-admin-backend', chart: 'osaan-ui', port: '3001', path: '/metrics' },
  { app: 'osaan-admin-ui', chart: 'osaan-ui' },
  { app: 'osaan-ui', chart: 'osaan-ui' },
];

for (const { app, chart, port, path } of apps) {
  test(`${app} renders the expected Prometheus scrape annotations on its pod template`, () => {
    const deployment = renderDeployment(app, { chart });
    const expected = port ? {
      'prometheus.io/scrape': 'true',
      'prometheus.io/port': port,
      'prometheus.io/scheme': 'http',
      'prometheus.io/path': path,
    } : {};

    assert.deepEqual(scrapeAnnotations(deployment.spec.template.metadata), expected);
    assert.deepEqual(scrapeAnnotations(deployment.metadata), {});
  });
}

test('the microservice chart can disable application scraping', () => {
  const deployment = renderDeployment('employee-service', { set: ['prometheus.enabled=false'] });
  assert.deepEqual(scrapeAnnotations(deployment.spec.template.metadata), {});
  assert.deepEqual(scrapeAnnotations(deployment.metadata), {});
});
