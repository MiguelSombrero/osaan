// Through the API server's service proxy, as Testkube's CLI does: kubectl suffices.
import { execFileSync } from 'node:child_process';

export const NAMESPACE = 'testkube';
const SERVICE = 'testkube-api-server:8088';

// cluster-verify's temporary copies carry its label.
export function workflowNames(list) {
  return list.items
    .filter((w) => w.metadata.labels?.['app.kubernetes.io/managed-by'] !== 'cluster-verify')
    .map((w) => w.metadata.name)
    .sort();
}

export function latestExecution(response) {
  const results = response?.results ?? [];
  if (results.length === 0) return null;
  return results.reduce((latest, run) => ((run.number ?? 0) > (latest.number ?? 0) ? run : latest));
}

export function kubectlJson(context, args) {
  const out = execFileSync('kubectl', ['--context', context, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(out);
}

export function declaredWorkflows(context) {
  return workflowNames(kubectlJson(context, ['-n', NAMESPACE, 'get', 'testworkflows.testworkflows.testkube.io', '-o', 'json']));
}

const API = `/api/v1/namespaces/${NAMESPACE}/services/${SERVICE}/proxy/v1`;

export const executionsPath = (workflow, pageSize = 1) =>
  `${API}/test-workflows/${encodeURIComponent(workflow)}/executions?pageSize=${pageSize}`;

// One execution, by its name or id.
export const executionPath = (execution) => `${API}/test-workflow-executions/${encodeURIComponent(execution)}`;

export function readExecutions(context, workflow) {
  return kubectlJson(context, ['get', '--raw', executionsPath(workflow)]);
}
