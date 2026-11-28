import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const CHART = fileURLToPath(new URL('../charts/osaan-microservice', import.meta.url));
const SERVICES = ['employee-service', 'skill-catalog-service', 'competence-profile-service', 'competence-matching-service'];
let decoder;

before(() => {
  // Let Helm parse its rendered YAML offline, without a cluster or a YAML package.
  decoder = mkdtempSync(join(tmpdir(), 'service-probes-'));
  mkdirSync(join(decoder, 'templates'));
  writeFileSync(join(decoder, 'Chart.yaml'), 'apiVersion: v2\nname: decoder\nversion: 0.1.0\n');
  writeFileSync(join(decoder, 'templates/deployment.yaml'), '{{ .Values.deployment | fromYaml | mustToJson }}\n');
});

after(() => {
  if (decoder) rmSync(decoder, { recursive: true, force: true });
});

for (const service of SERVICES) {
  test(`${service} allows a two-minute startup and keeps steady-state liveness`, () => {
    const manifest = execFileSync('helm', [
      'template', service, CHART, '-f', join(CHART, 'values', `${service}.yaml`),
      '--show-only', 'templates/deployment.yaml',
    ], { encoding: 'utf8' });
    const rendered = join(decoder, 'deployment.yaml');
    writeFileSync(rendered, manifest);
    const json = execFileSync('helm', [
      'template', 'decoder', decoder, '--set-file', `deployment=${rendered}`,
    ], { encoding: 'utf8' });
    const deployment = JSON.parse(json.replace(/^---\r?\n# Source: [^\n]*\n/, ''));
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
