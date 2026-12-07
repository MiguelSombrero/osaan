// Every Osaan workload deploys from the one app chart, with the values that its
// ApplicationSet lists. What the chart promises every pod, whichever values
// file forgot it, is checked on the rendered manifests.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APPS } from './cluster-verify.mjs';
import { APP_CHART, APP_NAMES, OSAAN_APPLICATIONS, renderApp, renderConfigMap, renderDeployment, valueFiles } from './render-chart.mjs';

test('every app of both ApplicationSets renders from the one chart, to a ConfigMap, a Service and a Deployment that take the release namespace', () => {
  assert.equal(APP_NAMES.length, 7);
  for (const application of OSAAN_APPLICATIONS) {
    assert.equal(application.spec.source.path, APP_CHART, application.metadata.name);
  }
  for (const app of APP_NAMES) {
    const documents = renderApp(app);
    assert.deepEqual(documents.map((d) => d.kind).sort(), ['ConfigMap', 'Deployment', 'Service'], app);
    for (const { kind, metadata } of documents) assert.equal(metadata.namespace, undefined, `${app} ${kind}`);
  }
});

test("each app's ApplicationSet lists the environment defaults that cluster-verify deploys it with", () => {
  assert.deepEqual(APPS.map((a) => a.name).sort(), [...APP_NAMES].sort());
  for (const { name, defaults } of APPS) {
    assert.ok(valueFiles(name)[0].endsWith(`/environments/osaan-dev/app-defaults/${defaults}.yaml`), name);
  }
});

for (const app of APP_NAMES) {
  test(`${app} runs hardened: restricted-level security context, a read-only root filesystem and a place to write`, () => {
    const pod = renderDeployment(app).spec.template.spec;
    assert.equal(pod.securityContext.runAsNonRoot, true);
    assert.equal(typeof pod.securityContext.runAsUser, 'number', 'a numeric user, which the kubelet can check against runAsNonRoot');
    assert.deepEqual(pod.securityContext.seccompProfile, { type: 'RuntimeDefault' });
    for (const container of pod.containers) {
      assert.equal(container.securityContext.allowPrivilegeEscalation, false, container.name);
      assert.equal(container.securityContext.readOnlyRootFilesystem, true, container.name);
      assert.equal(container.securityContext.privileged, undefined, container.name);
      assert.deepEqual(container.securityContext.capabilities, { drop: ['ALL'] }, container.name);
      // The root filesystem cannot be written, so every runtime path is a volume that can.
      const scratch = pod.volumes.filter((v) => v.emptyDir).map((v) => v.name);
      const writable = container.volumeMounts.filter((m) => scratch.includes(m.name)).map((m) => m.mountPath);
      assert.ok(writable.includes('/tmp'), `${app} can write /tmp`);
    }
  });
}

test("a changed ConfigMap value changes the pod template's checksum, an unchanged one does not", () => {
  const checksum = (options) => renderDeployment('employee-service', options).spec.template.metadata.annotations['checksum/config'];
  const before = checksum();
  assert.match(before, /^[0-9a-f]{64}$/);
  assert.equal(checksum(), before);
  assert.notEqual(checksum({ set: ['configMap.data.LOGGING_LEVEL_APPLICATION=ERROR'] }), before);
  // The ConfigMap the checksum covers is the one the pod reads.
  const { name } = renderConfigMap('employee-service').metadata;
  assert.equal(renderDeployment('employee-service').spec.template.spec.containers[0].envFrom[0].configMapRef.name, name);
});
