// A Secret's values never pass through the app chart, so no checksum restarts a
// pod when one changes. Reloader does, for the workloads that carry its
// annotation, and one without it keeps the old value until restarted by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { renderSource } from './memory-budget.mjs';
import { APP_NAMES, renderDeployment } from './render-chart.mjs';
import { readYaml } from './test-support/read-yaml.mjs';

const ANNOTATION = 'secret.reloader.stakater.com/auto';

const secretsRead = (pod) => [...(pod.initContainers ?? []), ...pod.containers]
  // A chart may render `env:` with nothing under it, which parses as null.
  .flatMap(({ env, envFrom }) => [...(env ?? []).map((v) => v.valueFrom?.secretKeyRef?.name), ...(envFrom ?? []).map((v) => v.secretRef?.name)])
  .concat((pod.volumes ?? []).flatMap((v) => [v.secret?.secretName, ...(v.projected?.sources ?? []).map((s) => s.secret?.name)]))
  .filter(Boolean);

const restartsWithItsSecrets = ({ metadata }) => metadata.annotations?.[ANNOTATION] === 'true';

test('every app that reads a Secret restarts when it changes', () => {
  const readers = APP_NAMES.map((app) => renderDeployment(app)).filter((d) => secretsRead(d.spec.template.spec).length > 0);
  assert.ok(readers.length > 0, 'no app reads a Secret');
  assert.deepEqual(readers.filter((d) => !restartsWithItsSecrets(d)).map((d) => d.metadata.name), []);
});

// Valkey reads the apps' passwords only when it starts: restarting the apps
// alone would leave it refusing them.
test('Valkey restarts when the passwords of its users change', () => {
  const { spec } = readYaml(fileURLToPath(new URL('../argocd/apps/valkey-app.yaml', import.meta.url)));
  const deployment = renderSource(spec.source, { namespace: spec.destination.namespace, name: 'valkey' })
    .find((d) => d.kind === 'Deployment');
  assert.ok(secretsRead(deployment.spec.template.spec).includes('redis-secret'));
  assert.ok(restartsWithItsSecrets(deployment), 'valkey carries no Reloader annotation');
});
