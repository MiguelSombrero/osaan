import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expiredProxyCertificate, expiredWorkloads, expiredZtunnelCertificates, formatExpired, summarize } from './cluster-status.mjs';

function app(name, sync, health) {
  const status = {};
  if (sync) status.sync = { status: sync };
  if (health) status.health = { status: health };
  return { metadata: { name, namespace: 'argocd' }, status };
}

test('all applications Synced and Healthy is ok', () => {
  const result = summarize({ items: [app('a', 'Synced', 'Healthy'), app('b', 'Synced', 'Healthy')] });
  assert.equal(result.ok, true);
  assert.deepEqual(result.notReady, []);
});

test('an OutOfSync application is not ok and is named', () => {
  const result = summarize({ items: [app('a', 'Synced', 'Healthy'), app('b', 'OutOfSync', 'Healthy')] });
  assert.equal(result.ok, false);
  assert.deepEqual(result.notReady, ['b']);
});

test('a Degraded or Progressing application is not ok', () => {
  const result = summarize({ items: [app('a', 'Synced', 'Degraded'), app('b', 'Synced', 'Progressing')] });
  assert.equal(result.ok, false);
  assert.deepEqual(result.notReady, ['a', 'b']);
});

test('an application with no status yet counts as Unknown and is not ok', () => {
  const result = summarize({ items: [app('a')] });
  assert.equal(result.ok, false);
  assert.deepEqual(result.rows, [{ name: 'a', sync: 'Unknown', health: 'Unknown' }]);
});

test('no applications at all is not ok', () => {
  const result = summarize({ items: [] });
  assert.equal(result.ok, false);
});

test('rows are sorted by name', () => {
  const result = summarize({ items: [app('zeta', 'Synced', 'Healthy'), app('alpha', 'Synced', 'Healthy')] });
  assert.deepEqual(result.rows.map((r) => r.name), ['alpha', 'zeta']);
});

test('an application that could not build its manifests is not ok, and its error is reported', () => {
  // What ArgoCD records when KSOPS cannot decrypt a secret: the sync status stays Unknown.
  const broken = app('secrets', 'Unknown', 'Healthy');
  broken.status.conditions = [
    { type: 'ComparisonError', message: 'error decrypting file "./secrets.enc.yaml": 0 successful groups required, got 0' },
  ];
  const result = summarize({ items: [app('a', 'Synced', 'Healthy'), broken] });
  assert.equal(result.ok, false);
  assert.deepEqual(result.notReady, ['secrets']);
  assert.deepEqual(result.errors, [
    { name: 'secrets', type: 'ComparisonError', message: 'error decrypting file "./secrets.enc.yaml": 0 successful groups required, got 0' },
  ]);
});

test('conditions that are not errors are not reported', () => {
  const warned = app('a', 'Synced', 'Healthy');
  warned.status.conditions = [{ type: 'SharedResourceWarning', message: 'shared' }];
  assert.deepEqual(summarize({ items: [warned] }).errors, []);
});

// --- Istio workload certificates ---
// Sample output of `istioctl ztunnel-config certificate <pod> -o json`.
const ztunnelDump = [
  { identity: 'spiffe://cluster.local/ns/osaan-dev/sa/employee-service', state: 'Available', certChain: [{ validFrom: '2026-12-01T08:00:00Z', expirationTime: '2026-12-02T08:00:00Z' }, { validFrom: '2026-01-01T00:00:00Z', expirationTime: '2036-01-01T00:00:00Z' }] },
  { identity: 'spiffe://cluster.local/ns/osaan-dev/sa/osaan-ui', state: 'Available', certChain: [{ validFrom: '2026-12-04T08:00:00Z', expirationTime: '2026-12-11T08:00:00Z' }] },
  { identity: 'spiffe://cluster.local/ns/osaan-dev/sa/skill-catalog-service', state: 'Unavailable', certChain: [] },
];
const NOW = new Date('2026-12-04T12:00:00Z');

test('a ztunnel certificate past its end is reported with its namespace and service account', () => {
  assert.deepEqual(expiredZtunnelCertificates(ztunnelDump, NOW), [
    { namespace: 'osaan-dev', serviceAccount: 'employee-service', expires: '2026-12-02T08:00:00Z' },
  ]);
});

test('a certificate with a week left, and an identity with none yet, are not reported as expired', () => {
  assert.deepEqual(expiredZtunnelCertificates(ztunnelDump.slice(1), NOW), []);
});

test('the intermediate certificates of a chain do not count, only the leaf', () => {
  const dump = [{ identity: 'spiffe://cluster.local/ns/a/sa/b', state: 'Available', certChain: [{ expirationTime: '2026-12-11T08:00:00Z' }, { expirationTime: '2022-03-18T13:04:49Z' }] }];
  assert.deepEqual(expiredZtunnelCertificates(dump, NOW), []);
});

// A throwaway self-signed certificate that was valid from 2026-12-04 04:56 to 2026-12-05 04:56 UTC.
const proxySecrets = { dynamicActiveSecrets: [
  { name: 'default', secret: { tlsCertificate: { certificateChain: { inlineBytes: 'LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUJsRENDQVRxZ0F3SUJBZ0lVSTJ3OFpKQU1nNEIzSEdrbERWU0tZODhlM2dJd0NnWUlLb1pJemowRUF3SXcKTURFV01CUUdBMVVFQ2d3TlkyeDFjM1JsY2k1c2IyTmhiREVXTUJRR0ExVUVBd3dOZEdWemRDMTNiM0pyYkc5aApaREFlRncweU5qRXlNRFF3TkRVMk1qZGFGdzB5TmpFeU1EVXdORFUyTWpkYU1EQXhGakFVQmdOVkJBb01EV05zCmRYTjBaWEl1Ykc5allXd3hGakFVQmdOVkJBTU1EWFJsYzNRdGQyOXlhMnh2WVdRd1dUQVRCZ2NxaGtqT1BRSUIKQmdncWhrak9QUU1CQndOQ0FBU09lRjZrZ214MFFiSloxNTNxNFYyK081SnVRdFI0YUpXZzFCS2R2TU5UdGxJdQpUMUh4U3pkR3U0dXRWUEJyUVd3YmI4c3ovU3hKMzJCMCttOU9TUlhBb3pJd01EQWRCZ05WSFE0RUZnUVV6NE5rCmJOb2tCbWtkZEgya05XVWVNMmM4aFhrd0R3WURWUjBUQVFIL0JBVXdBd0VCL3pBS0JnZ3Foa2pPUFFRREFnTkkKQURCRkFpRUFnR3dqYnlDK0ZiNm9qU1h0L0lEMGVFVVkwQjBqcGhTVTM3MFkyeVNrVTVzQ0lDY3FwWHc1OExFagpTVDhPSVg4R2Zma1prTTRMWWxYb1JSVFlzWkVFT3dCeAotLS0tLUVORCBDRVJUSUZJQ0FURS0tLS0tCg==' } } } },
  { name: 'ROOTCA', secret: { validationContext: {} } },
] };

test('an Envoy proxy whose workload certificate has ended is reported, one that has not is not', () => {
  assert.equal(expiredProxyCertificate(proxySecrets, new Date('2026-12-06T00:00:00Z')), '2026-12-05T04:56:27.000Z');
  assert.equal(expiredProxyCertificate(proxySecrets, new Date('2026-12-04T12:00:00Z')), null);
  assert.equal(expiredProxyCertificate({ dynamicActiveSecrets: [] }, NOW), null);
});

const pod = (namespace, name, serviceAccountName, owner) => ({
  metadata: { namespace, name, ownerReferences: owner ? [owner] : [] },
  spec: { serviceAccountName },
});
const pods = { items: [
  pod('osaan-dev', 'employee-service-dep-7d9f8c6b5-x2x4z', 'employee-service', { kind: 'ReplicaSet', name: 'employee-service-dep-7d9f8c6b5' }),
  pod('osaan-dev', 'employee-service-dep-7d9f8c6b5-q9w8e', 'employee-service', { kind: 'ReplicaSet', name: 'employee-service-dep-7d9f8c6b5' }),
  pod('osaan-dev', 'osaan-ui-dep-5c6d7f8b9-aaaaa', 'osaan-ui', { kind: 'ReplicaSet', name: 'osaan-ui-dep-5c6d7f8b9' }),
  pod('osaan-dev', 'rabbitmq-server-0', 'rabbitmq', { kind: 'StatefulSet', name: 'rabbitmq-server' }),
] };

test('an expired identity names the workload that runs it, once, and how to recreate it', () => {
  const workloads = expiredWorkloads([
    { namespace: 'osaan-dev', serviceAccount: 'employee-service', expires: '2026-12-02T08:00:00Z' },
    { namespace: 'osaan-dev', serviceAccount: 'rabbitmq', expires: '2026-12-03T08:00:00Z' },
  ], pods, 'k3d-osaan-dev');
  assert.deepEqual(workloads, [
    { name: 'osaan-dev/deploy/employee-service-dep', expires: '2026-12-02T08:00:00Z', command: 'kubectl --context k3d-osaan-dev -n osaan-dev rollout restart deploy/employee-service-dep' },
    { name: 'osaan-dev/pod/rabbitmq-server-0', expires: '2026-12-03T08:00:00Z', command: 'kubectl --context k3d-osaan-dev -n osaan-dev delete pod rabbitmq-server-0' },
  ]);
});

test('the report lists each workload with its recreate command, and says nothing when none expired', () => {
  assert.deepEqual(formatExpired([]), []);
  const lines = formatExpired([{ name: 'osaan-dev/deploy/x', expires: '2026-12-02T08:00:00Z', command: 'kubectl rollout restart deploy/x' }]);
  assert.match(lines[0], /Expired Istio workload certificates/);
  assert.equal(lines[1], '  osaan-dev/deploy/x (expired 2026-12-02T08:00:00Z): kubectl rollout restart deploy/x');
});
