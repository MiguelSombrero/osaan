// Reads Testkube's workflow executions through the Kubernetes API server's service
// proxy, the way Testkube's own CLI does: it needs kubectl and nothing else.
import { execFileSync } from 'node:child_process';

export const NAMESPACE = 'testkube';
const SERVICE = 'testkube-api-server:8088';

// The TestWorkflows a person declared. cluster-verify's temporary copies carry its label.
export function workflowNames(list) {
  return list.items
    .filter((w) => w.metadata.labels?.['app.kubernetes.io/managed-by'] !== 'cluster-verify')
    .map((w) => w.metadata.name)
    .sort();
}

// The newest execution in a TestWorkflowExecutionsResult, or null if the workflow never ran.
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

export function readExecutions(context, workflow) {
  const path = `/api/v1/namespaces/${NAMESPACE}/services/${SERVICE}/proxy/v1/test-workflows/${encodeURIComponent(workflow)}/executions?pageSize=1`;
  return kubectlJson(context, ['get', '--raw', path]);
}
