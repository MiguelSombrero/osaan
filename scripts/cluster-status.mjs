#!/usr/bin/env node
// Prints every ArgoCD application's sync and health status in k3d-osaan-dev,
// then each Testkube workflow's latest execution, names every workload whose
// Istio certificate has expired and how to recreate it, and names every
// cert-manager Certificate that is not Ready or ends within 30 days. Exits
// non-zero unless every application is Synced and Healthy, no workflow's latest
// execution failed, no Istio certificate has expired and every Certificate is
// Ready and in date. A check that could not run (istioctl missing, a proxy that
// does not answer) fails it too: unchecked is not good.
// Usage: node scripts/cluster-status.mjs [--context <kube-context>]
import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { declaredWorkflows, latestExecution, readExecutions } from './testkube-api.mjs';

// A latest execution that did not pass and is not on its way to: queued, starting,
// running and paused ones are still going.
const NOT_PASSED = new Set(['failed', 'aborted', 'canceled']);

export function summarize(list) {
  const rows = list.items
    .map((item) => ({
      name: item.metadata.name,
      sync: item.status?.sync?.status ?? 'Unknown',
      health: item.status?.health?.status ?? 'Unknown',
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const notReady = rows.filter((r) => r.sync !== 'Synced' || r.health !== 'Healthy').map((r) => r.name);
  // ArgoCD reports a manifest it could not build, such as a secret KSOPS cannot
  // decrypt, as a ComparisonError condition beside an Unknown sync status.
  const errors = list.items.flatMap((item) =>
    (item.status?.conditions ?? [])
      .filter((c) => c.type.endsWith('Error'))
      .map((c) => ({ name: item.metadata.name, type: c.type, message: c.message })),
  );
  return { rows, notReady, errors, ok: rows.length > 0 && notReady.length === 0 };
}

// Istio's workload certificates stop renewing while the Mac sleeps and the
// cluster's VM with it (docs/common-failures.md); the pods then answer 503 until
// they are recreated.

// ztunnel's certificates for the workloads on its node (`istioctl
// ztunnel-config certificate -o json`): the ones whose leaf is past its end.
export function expiredZtunnelCertificates(certificates, now = new Date()) {
  return certificates.flatMap((certificate) => {
    const match = /^spiffe:\/\/[^/]+\/ns\/([^/]+)\/sa\/([^/]+)$/.exec(certificate.identity ?? '');
    const expires = certificate.certChain?.[0]?.expirationTime;
    if (!match || !expires || new Date(expires) > now) return [];
    return [{ namespace: match[1], serviceAccount: match[2], expires }];
  });
}

// The workload certificate of an Envoy proxy (a waypoint, the ingress gateway)
// from `istioctl proxy-config secret -o json`, when it has expired.
export function expiredProxyCertificate(dump, now = new Date()) {
  const secret = (dump.dynamicActiveSecrets ?? []).find((s) => s.name === 'default');
  const encoded = secret?.secret?.tlsCertificate?.certificateChain?.inlineBytes;
  if (!encoded) return null;
  const expires = new Date(new X509Certificate(Buffer.from(encoded, 'base64')).validTo);
  return expires > now ? null : expires.toISOString();
}

// What to recreate for a pod: its Deployment (a ReplicaSet's name ends in a hash),
// or the pod itself when an operator or a StatefulSet owns it.
export function recreation(pod, context) {
  const owner = pod.metadata.ownerReferences?.[0];
  const { name, namespace } = pod.metadata;
  const kubectl = `kubectl --context ${context} -n ${namespace}`;
  if (owner?.kind === 'ReplicaSet') {
    const deployment = owner.name.replace(/-[a-z0-9]+$/, '');
    return { workload: `deploy/${deployment}`, command: `${kubectl} rollout restart deploy/${deployment}` };
  }
  return { workload: `pod/${name}`, command: `${kubectl} delete pod ${name}` };
}

// One entry per workload with an expired certificate: the pods that run it and
// the command that recreates it. Identities are service accounts; the pods that
// use one are its workloads.
export function expiredWorkloads(expired, pods, context) {
  const found = new Map();
  for (const { namespace, serviceAccount, expires } of expired) {
    for (const pod of pods.items.filter((p) => p.metadata.namespace === namespace && (p.spec.serviceAccountName ?? 'default') === serviceAccount)) {
      const { workload, command } = recreation(pod, context);
      found.set(`${namespace}/${workload}`, { name: `${namespace}/${workload}`, expires, command });
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function formatExpired(workloads) {
  if (workloads.length === 0) return [];
  return [
    'Expired Istio workload certificates (recreate the workload to get a new one):',
    ...workloads.map((w) => `  ${w.name} (expired ${w.expires}): ${w.command}`),
  ];
}

// cert-manager renews its Certificates (the cluster CA, the gateway, Keycloak and
// database certificates) on its own, and a renewal that fails stays invisible until
// a handshake does. A Certificate renews long before 30 days are left, so one that
// is that close to its end, or not Ready, has a renewal that is not working.
const CERTIFICATE_WARNING_DAYS = 30;

// The problems with the Certificates of `kubectl get certificates -A -o json`, one
// line each, naming the Certificate. Empty when every one is Ready and in date.
export function certificateProblems(list, now = new Date()) {
  const limit = new Date(now.getTime() + CERTIFICATE_WARNING_DAYS * 24 * 60 * 60 * 1000);
  return list.items.flatMap((item) => {
    const name = `${item.metadata.namespace}/${item.metadata.name}`;
    const ready = (item.status?.conditions ?? []).find((c) => c.type === 'Ready');
    if (ready?.status !== 'True') return [`${name}: not Ready${ready?.message ? ` (${ready.message})` : ''}`];
    const notAfter = item.status?.notAfter;
    if (notAfter && new Date(notAfter) < limit) {
      return [`${name}: ends ${notAfter}, within ${CERTIFICATE_WARNING_DAYS} days`];
    }
    return [];
  });
}

const run = (command, args) => execFileSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

// Asks every ztunnel and every Gateway API proxy for its certificates. A proxy
// that cannot be asked is returned, not hidden: an unchecked certificate is not a good one.
function checkCertificates(context) {
  const kubectl = (...args) => JSON.parse(run('kubectl', ['--context', context, ...args, '-o', 'json']));
  const ztunnels = kubectl('get', 'pods', '-n', 'istio-system', '-l', 'app=ztunnel');
  const proxies = kubectl('get', 'pods', '-A', '-l', 'gateway.istio.io/managed');
  const expired = [];
  // An ambient mesh runs a ztunnel on every node: none found means nothing was asked.
  const unchecked = ztunnels.items.length === 0 ? ['istio-system: no ztunnel pod found'] : [];
  const istioctl = (pod, namespace, ...args) =>
    JSON.parse(run('istioctl', ['--context', context, ...args, `${pod}.${namespace}`, '-o', 'json']));
  for (const { metadata } of ztunnels.items) {
    try {
      expired.push(...expiredZtunnelCertificates(istioctl(metadata.name, metadata.namespace, 'ztunnel-config', 'certificate')));
    } catch (error) {
      unchecked.push(`${metadata.namespace}/${metadata.name}: ${error.message.split('\n')[0]}`);
    }
  }
  const proxyExpired = [];
  for (const { metadata, spec } of proxies.items) {
    try {
      const expires = expiredProxyCertificate(istioctl(metadata.name, metadata.namespace, 'proxy-config', 'secret'));
      if (expires) proxyExpired.push({ namespace: metadata.namespace, serviceAccount: spec.serviceAccountName ?? 'default', expires });
    } catch (error) {
      unchecked.push(`${metadata.namespace}/${metadata.name}: ${error.message.split('\n')[0]}`);
    }
  }
  const pods = kubectl('get', 'pods', '-A');
  return { workloads: expiredWorkloads([...expired, ...proxyExpired], pods, context), unchecked };
}

// The workload certificates, or what is left unchecked when asking fails as a
// whole: istioctl missing, or the cluster unreachable.
export function checkedCertificates(check) {
  try {
    return check();
  } catch (error) {
    return { workloads: [], unchecked: [`the workload certificates: ${error.message.split('\n')[0]}`] };
  }
}

// What cluster-status exits 0 for: everything checked, and everything good.
export function passes({ applications, runs, certificates, certManager }) {
  return applications.ok && runs.ok && certificates.workloads.length === 0 && certificates.unchecked.length === 0 && certManager.length === 0;
}

// entries: { workflow, response } as Testkube's API answered, or { workflow, error }.
export function summarizeExecutions(entries) {
  const rows = [];
  const failed = [];
  for (const { workflow, response, error } of entries) {
    if (error) {
      failed.push({ workflow, status: 'unreadable', execution: '', message: `${workflow}: could not read its executions: ${error}` });
      continue;
    }
    const run = latestExecution(response);
    const row = run
      ? { workflow, status: run.result?.status ?? 'unknown', execution: run.name, at: run.statusAt ?? '' }
      : { workflow, status: 'never run', execution: '', at: '' };
    rows.push(row);
    if (NOT_PASSED.has(row.status)) {
      failed.push({
        workflow,
        status: row.status,
        execution: row.execution,
        message: `${workflow}: latest execution ${row.execution} ${row.status} (${row.at}); open its report with: make test-report WORKFLOW=${workflow}`,
      });
    }
  }
  return { rows, failed, ok: failed.length === 0 };
}

function readWorkflowExecutions(context) {
  let names;
  try {
    names = declaredWorkflows(context);
  } catch (err) {
    return [{ workflow: 'testworkflows', error: String(err.stderr || err.message).trim() }];
  }
  return names.map((workflow) => {
    try {
      return { workflow, response: readExecutions(context, workflow) };
    } catch (err) {
      return { workflow, error: String(err.stderr || err.message).trim() };
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const contextFlag = process.argv.indexOf('--context');
  const context = contextFlag > -1 ? process.argv[contextFlag + 1] : 'k3d-osaan-dev';
  if (!context) {
    console.error('Usage: node scripts/cluster-status.mjs [--context <kube-context>]');
    process.exit(2);
  }
  const json = execFileSync(
    'kubectl',
    ['--context', context, 'get', 'applications.argoproj.io', '-A', '-o', 'json'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  const applications = summarize(JSON.parse(json));
  const { rows, notReady, errors, ok } = applications;
  const width = Math.max(4, ...rows.map((r) => r.name.length));
  console.log(`${'NAME'.padEnd(width)}  ${'SYNC'.padEnd(10)}  HEALTH`);
  for (const r of rows) console.log(`${r.name.padEnd(width)}  ${r.sync.padEnd(10)}  ${r.health}`);
  for (const e of errors) console.error(`${e.name}: ${e.type}: ${e.message}`);
  if (rows.length === 0) console.error('No ArgoCD applications found.');
  else if (!ok) console.error(`\nNot Synced and Healthy: ${notReady.join(', ')}`);

  const runs = summarizeExecutions(readWorkflowExecutions(context));
  if (runs.rows.length > 0) {
    const w = Math.max(8, ...runs.rows.map((r) => r.workflow.length));
    const s = Math.max(6, ...runs.rows.map((r) => r.status.length));
    console.log(`\n${'WORKFLOW'.padEnd(w)}  ${'LATEST'.padEnd(s)}  EXECUTION`);
    for (const r of runs.rows) console.log(`${r.workflow.padEnd(w)}  ${r.status.padEnd(s)}  ${r.execution}`);
  }
  for (const f of runs.failed) console.error(f.message);
  const certificates = checkedCertificates(() => checkCertificates(context));
  let certManager = [];
  try {
    certManager = certificateProblems(JSON.parse(run('kubectl', ['--context', context, 'get', 'certificates.cert-manager.io', '-A', '-o', 'json'])));
  } catch (error) {
    certManager = [`could not read the cert-manager Certificates: ${error.message.split('\n')[0]}`];
  }
  if (certManager.length > 0) console.error(`\ncert-manager Certificates to fix:\n${certManager.map((l) => `  ${l}`).join('\n')}`);
  const lines = formatExpired(certificates.workloads);
  if (lines.length > 0) console.error(`\n${lines.join('\n')}`);
  for (const line of certificates.unchecked) console.error(`Could not check ${line}`);
  process.exit(passes({ applications, runs, certificates, certManager }) ? 0 : 1);
}
