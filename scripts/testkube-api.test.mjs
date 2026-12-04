import assert from 'node:assert/strict';
import { test } from 'node:test';
import { latestExecution, workflowNames } from './testkube-api.mjs';

const workflow = (name, labels) => ({ metadata: { name, labels } });

test('the declared workflows are listed by name, without cluster-verify\'s temporary copies', () => {
  const list = {
    items: [
      workflow('osaan-ui-e2e', { type: 'e2e' }),
      workflow('osaan-ui-e2e-local', { 'app.kubernetes.io/managed-by': 'cluster-verify' }),
      workflow('cluster-smoke'),
    ],
  };
  assert.deepEqual(workflowNames(list), ['cluster-smoke', 'osaan-ui-e2e']);
});

test('the latest execution is the one with the highest number, whatever the order', () => {
  const run = (number) => ({ number, name: `w-${number}` });
  assert.equal(latestExecution({ results: [run(2), run(7), run(5)] }).name, 'w-7');
  assert.equal(latestExecution({ results: [] }), null);
  assert.equal(latestExecution(undefined), null);
});
