import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize, summarizeExecutions } from './cluster-status.mjs';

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
