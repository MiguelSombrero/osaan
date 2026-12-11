// A violation is refused only in the cluster, when the pod is created.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseDocuments, renderSource } from './memory-budget.mjs';
import { APP_NAMES, renderDeployment } from './render-chart.mjs';
import { parseYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const ENVIRONMENT = fileURLToPath(new URL('../environments/osaan-dev', import.meta.url));
const NAMESPACE = 'osaan-dev';

const VOLUME_TYPES = ['configMap', 'csi', 'downwardAPI', 'emptyDir', 'ephemeral', 'persistentVolumeClaim', 'projected', 'secret'];
const SECCOMP_TYPES = ['RuntimeDefault', 'Localhost'];
const SELINUX_TYPES = [undefined, '', 'container_t', 'container_init_t', 'container_kvm_t', 'container_engine_t'];

function restrictedViolations(pod) {
  const found = [];
  const podContext = pod.securityContext ?? {};
  const containers = [...(pod.initContainers ?? []), ...(pod.containers ?? []), ...(pod.ephemeralContainers ?? [])];

  for (const key of ['hostNetwork', 'hostPID', 'hostIPC']) if (pod[key]) found.push(key);
  for (const volume of pod.volumes ?? []) {
    const type = Object.keys(volume).find((key) => key !== 'name');
    if (!VOLUME_TYPES.includes(type)) found.push(`volume ${volume.name} is ${type}`);
  }
  if (podContext.sysctls) found.push('sysctls'); // restricted allows a few; osaan-dev needs none

  const settings = (context, where) => {
    if (context.runAsUser === 0) found.push(`${where} runs as user 0`);
    const profile = context.seccompProfile;
    if (profile && !SECCOMP_TYPES.includes(profile.type)) found.push(`${where} sets seccomp ${profile.type}`);
    if (context.windowsOptions?.hostProcess) found.push(`${where} is a host process`);
    if (context.appArmorProfile?.type === 'Unconfined') found.push(`${where} is AppArmor unconfined`);
    const { type, user, role } = context.seLinuxOptions ?? {};
    if (!SELINUX_TYPES.includes(type) || user || role) found.push(`${where} sets SELinux options`);
  };
  settings(podContext, 'the pod');

  for (const container of containers) {
    const { name } = container;
    const context = container.securityContext ?? {};
    settings(context, name);
    if (context.privileged) found.push(`${name} is privileged`);
    if (context.procMount && context.procMount !== 'Default') found.push(`${name} changes /proc`);
    if (context.allowPrivilegeEscalation !== false) found.push(`${name} allows privilege escalation`);
    if ((context.runAsNonRoot ?? podContext.runAsNonRoot) !== true) found.push(`${name} may run as root`);
    if (!(context.seccompProfile ?? podContext.seccompProfile)) found.push(`${name} has no seccomp profile`);
    if (!context.capabilities?.drop?.includes('ALL')) found.push(`${name} does not drop all capabilities`);
    if (context.capabilities?.add?.some((c) => c !== 'NET_BIND_SERVICE')) found.push(`${name} adds capabilities`);
    if (container.ports?.some((port) => port.hostPort)) found.push(`${name} takes a host port`);
    const handlers = [container.livenessProbe, container.readinessProbe, container.startupProbe, container.lifecycle?.postStart, container.lifecycle?.preStop];
    if (handlers.some((h) => h?.httpGet?.host || h?.tcpSocket?.host)) found.push(`${name} probes a host`);
  }
  return found;
}

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);

// Every document of an environment that lands in its namespace: one that names
// the namespace, or names none in platform/, which Argo CD syncs there.
const declaredIn = (environment, namespace) => walk(environment)
  .filter((file) => /\.ya?ml$/.test(file))
  .filter((file) => /^kind:[ \t]*(Pod|Deployment|ReplicaSet|StatefulSet|DaemonSet|Job|CronJob|Gateway|ConfigMap)\b/m.test(readFileSync(file, 'utf8')))
  .flatMap((file) => parseDocuments(readFileSync(file, 'utf8')).filter(({ metadata }) =>
    (metadata?.namespace ?? (relative(environment, file).startsWith('platform/') ? namespace : undefined)) === namespace));
const declared = declaredIn(ENVIRONMENT, NAMESPACE);

const podSpecOf = ({ kind, spec }) => {
  if (kind === 'Pod') return spec;
  if (kind === 'CronJob') return spec.jobTemplate.spec.template.spec;
  return ['Deployment', 'ReplicaSet', 'StatefulSet', 'DaemonSet', 'Job'].includes(kind) ? spec.template.spec : undefined;
};

test('the rules refuse a pod spec that is not hardened', () => {
  const bare = { hostNetwork: true, containers: [{ name: 'app' }], volumes: [{ name: 'node', hostPath: { path: '/' } }] };
  assert.deepEqual(restrictedViolations(bare), [
    'hostNetwork',
    'volume node is hostPath',
    'app allows privilege escalation',
    'app may run as root',
    'app has no seccomp profile',
    'app does not drop all capabilities',
  ]);
});

test('every app the chart deploys to osaan-dev meets the restricted level', () => {
  for (const app of APP_NAMES) assert.deepEqual(restrictedViolations(renderDeployment(app).spec.template.spec), [], app);
});

test('every workload the environment declares for osaan-dev meets the restricted level', () => {
  const workloads = declared.filter(podSpecOf);
  assert.ok(workloads.some((w) => w.metadata.name === 'mailpit-dep'), 'Mailpit is among them');
  for (const workload of workloads) assert.deepEqual(restrictedViolations(podSpecOf(workload)), [], workload.metadata.name);
});

test('every workload the environment declares for osaan-staging meets the restricted level', () => {
  const staging = declaredIn(fileURLToPath(new URL('../environments/osaan-staging', import.meta.url)), 'osaan-staging');
  const workloads = staging.filter(podSpecOf);
  assert.ok(workloads.some((w) => w.metadata.name === 'mailpit-dep'), 'Mailpit is among them');
  for (const workload of workloads) assert.deepEqual(restrictedViolations(podSpecOf(workload)), [], workload.metadata.name);
  const waypoint = staging.find((d) => d.kind === 'Gateway');
  const overlay = parseYaml(staging.find((d) => d.kind === 'ConfigMap' && d.metadata.name === waypoint.spec.infrastructure.parametersRef.name).data.deployment).spec.template.spec;
  assert.deepEqual(restrictedViolations(overlaid(GENERATED_WAYPOINT, overlay)), []);
});

test('every chart an Application installs into osaan-dev meets the restricted level', () => {
  const apps = fileURLToPath(new URL('../argocd/apps', import.meta.url));
  const charts = readdirSync(apps).flatMap((file) => readYamlDocuments(join(apps, file)))
    .filter(({ kind, spec }) => kind === 'Application' && spec.source.chart && spec.destination.namespace === NAMESPACE);
  assert.ok(charts.some((app) => app.metadata.name === 'reloader'), 'Reloader is among them');
  for (const { metadata, spec } of charts) {
    const workloads = renderSource(spec.source, { namespace: NAMESPACE, name: metadata.name })
      .filter((d) => d.metadata.annotations?.['helm.sh/hook'] !== 'test' && podSpecOf(d));
    assert.ok(workloads.length > 0, metadata.name);
    for (const workload of workloads) assert.deepEqual(restrictedViolations(podSpecOf(workload)), [], workload.metadata.name);
  }
});

// What the Deployment that istiod 1.32 generates for a waypoint sets of its own.
const GENERATED_WAYPOINT = {
  containers: [{
    name: 'istio-proxy',
    securityContext: { allowPrivilegeEscalation: false, capabilities: { drop: ['ALL'] }, privileged: false, runAsNonRoot: true, runAsUser: 1337 },
  }],
};

// The overlay is a strategic merge patch: maps merge, containers merge by name
// and one that the generated pod does not have is added.
const overlaid = (generated, overlay = {}) => {
  const merged = (base, patch) => ({ ...base, ...patch, securityContext: { ...base?.securityContext, ...patch?.securityContext } });
  const names = new Set([...generated.containers, ...(overlay.containers ?? [])].map((c) => c.name));
  const named = (pod, name) => pod.containers?.find((c) => c.name === name);
  return { ...merged(generated, overlay), containers: [...names].map((name) => merged(named(generated, name), named(overlay, name))) };
};

test("the waypoint that istiod generates meets the restricted level with its Gateway's overlay", () => {
  const waypoints = declared.filter((d) => d.kind === 'Gateway' && d.spec.gatewayClassName === 'istio-waypoint');
  assert.ok(waypoints.length > 0, 'osaan-dev has a waypoint');
  for (const { metadata, spec } of waypoints) {
    const ref = spec.infrastructure?.parametersRef;
    const options = declared.find((d) => d.kind === 'ConfigMap' && d.metadata.name === ref?.name);
    if (ref) assert.ok(options, `${ref.name} is declared in ${NAMESPACE}`);
    const overlay = options?.data.deployment ? parseYaml(options.data.deployment).spec?.template?.spec : undefined;
    assert.deepEqual(restrictedViolations(overlaid(GENERATED_WAYPOINT, overlay)), [], metadata.name);
  }
});
