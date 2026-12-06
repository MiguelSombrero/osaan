import { test } from 'node:test';
import assert from 'node:assert/strict';
import { certificateProblems, checkedCertificates, passes, expiredProxyCertificate, expiredWorkloads, expiredZtunnelCertificates, formatExpired, summarize, summarizeExecutions } from './cluster-status.mjs';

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

// What GET /v1/test-workflows/<name>/executions?pageSize=1 answers in Testkube 2.16
// (TestWorkflowExecutionsResult in its OpenAPI), cut down to what is read.
function executions(workflow, ...runs) {
  const results = runs.map(([number, status, statusAt]) => ({
    id: `67${String(number).padStart(22, '0')}`,
    name: `${workflow}-${number}`,
    number,
    workflow: { name: workflow, namespace: 'testkube' },
    statusAt,
    result: { status, startedAt: statusAt },
  }));
  return { entry: { workflow, response: { totals: { results: results.length }, filtered: { results: results.length }, results } } };
}

test('a workflow whose latest execution passed is ok, and its run is listed', () => {
  const result = summarizeExecutions([executions('osaan-ui-e2e', [12, 'passed', '2026-12-04T10:00:00Z']).entry]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.failed, []);
  assert.deepEqual(result.rows, [
    { workflow: 'osaan-ui-e2e', status: 'passed', execution: 'osaan-ui-e2e-12', at: '2026-12-04T10:00:00Z' },
  ]);
});

test('a workflow whose latest execution failed is not ok, and names the command that opens its report', () => {
  const result = summarizeExecutions([
    executions('cluster-smoke', [3, 'passed', '2026-12-04T09:00:00Z']).entry,
    executions('osaan-ui-e2e', [12, 'failed', '2026-12-04T10:00:00Z']).entry,
  ]);
  assert.equal(result.ok, false);
  assert.deepEqual(result.failed, [
    {
      workflow: 'osaan-ui-e2e',
      status: 'failed',
      execution: 'osaan-ui-e2e-12',
      message: 'osaan-ui-e2e: latest execution osaan-ui-e2e-12 failed (2026-12-04T10:00:00Z); open its report with: make test-report WORKFLOW=osaan-ui-e2e',
    },
  ]);
});

test('only the latest execution counts: a pass after a failure is ok, a failure after a pass is not', () => {
  const recovered = summarizeExecutions([executions('w', [4, 'passed', 't4'], [3, 'failed', 't3']).entry]);
  assert.equal(recovered.ok, true);
  const broken = summarizeExecutions([executions('w', [3, 'passed', 't3'], [4, 'failed', 't4']).entry]);
  assert.equal(broken.ok, false);
  assert.equal(broken.rows[0].execution, 'w-4');
});

test('an aborted or canceled latest execution is not ok either', () => {
  for (const status of ['aborted', 'canceled']) {
    assert.equal(summarizeExecutions([executions('w', [1, status, 't']).entry]).ok, false, status);
  }
});

test('a queued or running execution is not a failure', () => {
  for (const status of ['queued', 'starting', 'running', 'paused']) {
    assert.equal(summarizeExecutions([executions('w', [1, status, 't']).entry]).ok, true, status);
  }
});

test('a workflow that never ran is listed without a status and is not a failure', () => {
  const result = summarizeExecutions([{ workflow: 'new-one', response: { totals: { results: 0 }, filtered: { results: 0 }, results: [] } }]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.rows, [{ workflow: 'new-one', status: 'never run', execution: '', at: '' }]);
});

test('an execution list that could not be read is not ok, and says why', () => {
  const result = summarizeExecutions([{ workflow: 'w', error: 'the server is currently unable to handle the request' }]);
  assert.equal(result.ok, false);
  assert.deepEqual(result.failed.map((f) => f.message), ['w: could not read its executions: the server is currently unable to handle the request']);
});

test('no workflows at all is not a failure of the executions', () => {
  assert.equal(summarizeExecutions([]).ok, true);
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

// --- cert-manager Certificates ---
// One item of `kubectl get certificates -A -o json`.
function certificate(name, { ready = 'True', notAfter, namespace = 'osaan-dev' } = {}) {
  const status = { conditions: [{ type: 'Ready', status: ready }] };
  if (notAfter) status.notAfter = notAfter;
  return { metadata: { name, namespace }, status };
}

test('Certificates that are Ready and have more than 30 days left are fine', () => {
  const list = { items: [certificate('osaan-certificate', { notAfter: '2027-01-10T00:00:00Z' }), certificate('ca-cert', { namespace: 'cert-manager', notAfter: '2036-12-01T00:00:00Z' })] };
  assert.deepEqual(certificateProblems(list, NOW), []);
});

test('a Certificate that is not Ready is named, with its namespace', () => {
  const list = { items: [certificate('ok', { notAfter: '2027-06-01T00:00:00Z' }), certificate('keycloak-cert', { ready: 'False' })] };
  const problems = certificateProblems(list, NOW);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /osaan-dev\/keycloak-cert/);
  assert.match(problems[0], /not Ready/);
});

test('a Certificate that expires in 10 days is named with its end date, one with 31 days left is not', () => {
  const list = { items: [certificate('osaan-db-server-cert', { notAfter: '2026-12-14T12:00:00Z' }), certificate('later', { notAfter: '2027-01-04T12:00:00Z' })] };
  const problems = certificateProblems(list, NOW);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /osaan-dev\/osaan-db-server-cert/);
  assert.match(problems[0], /2026-12-14T12:00:00Z/);
});

test('a Certificate that is neither Ready nor in date is named once; one with no status yet is not Ready', () => {
  const list = { items: [certificate('both', { ready: 'False', notAfter: '2026-12-05T00:00:00Z' }), { metadata: { name: 'new', namespace: 'osaan-dev' } }] };
  const problems = certificateProblems(list, NOW);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /osaan-dev\/both/);
  assert.match(problems[1], /osaan-dev\/new/);
});

// make cluster-status is a gate: what it could not check is not what it found good.
const healthy = { applications: { ok: true }, runs: { ok: true }, certificates: { workloads: [], unchecked: [] }, certManager: [] };

test('everything checked and good passes', () => {
  assert.equal(passes(healthy), true);
});

test('a workload certificate that could not be checked fails, though nothing else is wrong', () => {
  const unchecked = { workloads: [], unchecked: ['istio-system/ztunnel-zj5z7: istioctl: not found'] };
  assert.equal(passes({ ...healthy, certificates: unchecked }), false);
});

test('a certificate check that fails as a whole, such as istioctl missing, leaves everything unchecked', () => {
  const missing = () => {
    throw new Error('spawnSync istioctl ENOENT');
  };
  const result = checkedCertificates(missing);
  assert.equal(result.unchecked.length, 1);
  assert.match(result.unchecked[0], /istioctl ENOENT/);
  assert.equal(passes({ ...healthy, certificates: result }), false);
});

test('an expired workload certificate, a failed application, a failed workflow and a bad Certificate each fail', () => {
  assert.equal(passes({ ...healthy, certificates: { workloads: [{ name: 'osaan-dev/deploy/x' }], unchecked: [] } }), false);
  assert.equal(passes({ ...healthy, applications: { ok: false } }), false);
  assert.equal(passes({ ...healthy, runs: { ok: false } }), false);
  assert.equal(passes({ ...healthy, certManager: ['osaan-dev/x: not Ready'] }), false);
});
