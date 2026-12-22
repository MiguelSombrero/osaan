// The real Applications render in `make verify`'s memory-budget step.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { applicationsIn } from './lib/applications.mjs';
import { mapLimit } from './lib/map-limit.mjs';
import { chartDirectory, renderSource } from './lib/render.mjs';
import {
  containerRequest, evaluate, gatewayResources, nodeAllocatableBytes, parseQuantity, podMemory, podsOf,
} from './memory-budget.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MI = 1024 ** 2;
const GI = 1024 ** 3;

test('quantities parse in every form Kubernetes accepts', () => {
  assert.equal(parseQuantity('128Mi'), 128 * MI);
  assert.equal(parseQuantity('1Gi'), GI);
  assert.equal(parseQuantity('1.5Gi'), 1.5 * GI);
  assert.equal(parseQuantity('512Ki'), 512 * 1024);
  assert.equal(parseQuantity('100M'), 100e6);
  assert.equal(parseQuantity('2G'), 2e9);
  assert.equal(parseQuantity('134217728'), 134217728);
  assert.equal(parseQuantity(134217728), 134217728);
  assert.equal(parseQuantity('129e6'), 129e6);
  assert.equal(parseQuantity('1E3'), 1000);
  assert.equal(parseQuantity('128974848000m'), 128974848);
  assert.throws(() => parseQuantity('128 MB'), /not a Kubernetes quantity/);
  assert.throws(() => parseQuantity('Mi'), /not a Kubernetes quantity/);
});

const container = (name, memory, limit) => ({ name, resources: { requests: memory && { memory }, limits: limit && { memory: limit } } });

test('a container with a limit and no request reserves its limit', () => {
  assert.equal(containerRequest(container('a', undefined, '256Mi')), 256 * MI);
  assert.equal(containerRequest(container('a', '64Mi', '256Mi')), 64 * MI);
  assert.equal(containerRequest({ name: 'a' }), null);
});

test('a pod needs the larger of its init containers and its app containers', () => {
  const apps = [container('a', '100Mi'), container('b', '50Mi')];
  assert.equal(podMemory({ containers: apps, initContainers: [container('i', '64Mi')] }).bytes, 150 * MI, 'app containers add up');
  assert.equal(podMemory({ containers: apps, initContainers: [container('i', '400Mi'), container('j', '300Mi')] }).bytes, 400 * MI, 'init containers run one at a time');
  // A restartable init container (a sidecar) keeps running, so it adds to the apps.
  const sidecar = { ...container('proxy', '40Mi'), restartPolicy: 'Always' };
  assert.equal(podMemory({ containers: apps, initContainers: [sidecar] }).bytes, 190 * MI);
});

test('a container with no memory request is named; an init container without one counts as zero', () => {
  const pod = podMemory({ containers: [container('app', '100Mi'), container('metrics')], initContainers: [{ name: 'copy' }] });
  assert.deepEqual(pod, { bytes: 100 * MI, missing: ['metrics'] });
});

const deployment = (name, replicas, memory) => ({ kind: 'Deployment', metadata: { name }, spec: { replicas, template: { spec: { containers: [container('c', memory)] } } } });

test('a pod is counted once for each replica, and a DaemonSet once for each node', () => {
  const daemon = { kind: 'DaemonSet', metadata: { name: 'agent' }, spec: { template: { spec: { containers: [container('c', '30Mi')] } } } };
  const pods = podsOf([deployment('web', 3, '100Mi'), deployment('default', undefined, '10Mi'), daemon], { nodes: 2 });
  assert.deepEqual(pods.map((p) => [p.name, p.replicas, p.bytes]), [['web', 3, 100 * MI], ['default', 1, 10 * MI], ['agent', 2, 30 * MI]]);
});

test('the pods an operator creates take the resources of its custom resource', () => {
  const docs = [
    { apiVersion: 'postgresql.cnpg.io/v1', kind: 'Cluster', metadata: { name: 'db' }, spec: { instances: 2, resources: { requests: { memory: '128Mi' } } } },
    { apiVersion: 'k8s.keycloak.org/v2alpha1', kind: 'Keycloak', metadata: { name: 'kc' }, spec: { resources: { requests: { memory: '640Mi' } } } },
    { apiVersion: 'rabbitmq.com/v1beta1', kind: 'RabbitmqCluster', metadata: { name: 'mq' }, spec: { replicas: 3, resources: { requests: { memory: '160Mi' } } } },
    // Another operator's Cluster is not CloudNativePG's.
    { apiVersion: 'example.com/v1', kind: 'Cluster', metadata: { name: 'other' }, spec: { instances: 9 } },
  ];
  assert.deepEqual(podsOf(docs).map((p) => [p.name, p.replicas, p.bytes]), [['db', 2, 128 * MI], ['kc', 1, 640 * MI], ['mq', 3, 160 * MI]]);
});

test("an Istio Gateway's proxy takes the request istiod's values give its class", () => {
  // What istiod's injector ConfigMap carries: its values, chart defaults merged in.
  const values = { global: { proxy: { resources: { requests: { memory: '64Mi' } } }, waypoint: { resources: { requests: { memory: '128Mi' } } } } };
  const injector = { kind: 'ConfigMap', metadata: { name: 'istio-sidecar-injector' }, data: { values: JSON.stringify(values) } };
  const gateway = (name, gatewayClassName) => ({ kind: 'Gateway', metadata: { name }, spec: { gatewayClassName } });
  const gateways = gatewayResources([injector]);
  const docs = [gateway('ingress', 'istio'), gateway('waypoint', 'istio-waypoint'), gateway('other', 'envoy')];
  assert.deepEqual(podsOf(docs, { gateways }).map((p) => [p.name, p.bytes, p.missing]), [['ingress', 64 * MI, []], ['waypoint', 128 * MI, []]]);
  // Without a request in istiod's values the proxy declares none, and the check names it.
  const bare = gatewayResources([{ ...injector, data: { values: JSON.stringify({ global: { proxy: {} } }) } }]);
  assert.deepEqual(podsOf([gateway('ingress', 'istio')], { gateways: bare })[0].missing, ['istio-proxy']);
  assert.deepEqual(gatewayResources([]), {}, 'no istiod, no gateway pods are known');
});

const pods = (...bytes) => bytes.map((b, i) => ({ kind: 'Deployment', name: `p${i}`, replicas: 1, bytes: b * MI, missing: [] }));

test('the budget fails above its share of allocatable and names how far', () => {
  const allocatable = 1000 * MI;
  assert.deepEqual(evaluate({ a: pods(400), b: pods(350) }, allocatable).problems, [], 'exactly 75% is within the budget');
  const over = evaluate({ a: pods(400), b: pods(351) }, allocatable);
  assert.equal(over.problems.length, 1);
  assert.match(over.problems[0], /751 Mi of the 750 Mi budget \(75% of the node's 1000 Mi allocatable\)/);
});

test('replicas multiply into the total', () => {
  const result = evaluate({ a: [{ ...pods(100)[0], replicas: 4 }] }, 1000 * MI);
  assert.equal(result.total, 400 * MI);
  assert.equal(result.rows[0].pods, 4);
});

test('a pod without a memory request is reported by name, counted as zero, and fails', () => {
  const missing = { kind: 'StatefulSet', name: 'db', replicas: 1, bytes: 0, missing: ['postgres', 'exporter'] };
  const result = evaluate({ data: [missing, ...pods(100)] }, 1000 * MI);
  assert.equal(result.total, 100 * MI);
  assert.deepEqual(result.problems, ['data: StatefulSet db declares no memory request for postgres, exporter']);
});

// The cluster measured 13.4 GiB allocatable on 2026-12-02 (task 11).
test("the node's allocatable memory follows setup-cluster.sh and matches what the cluster reports", () => {
  const allocatable = nodeAllocatableBytes(readFileSync(join(ROOT, 'setup-cluster.sh'), 'utf8'));
  assert.ok(Math.abs(allocatable / GI - 13.4) < 0.05, `${(allocatable / GI).toFixed(2)} GiB`);
  const script = (memory, evict, reserved) =>
    `k3d cluster create x --servers-memory ${memory}m --k3s-arg '--kubelet-arg=eviction-hard=memory.available<${evict}Mi,nodefs.available<5%@server:*' --k3s-arg '--kubelet-arg=system-reserved=memory=${reserved}Gi@server:*'`;
  const base = nodeAllocatableBytes(script(10000, 1000, 2));
  assert.equal(nodeAllocatableBytes(script(11000, 1000, 2)) - base, 1000 * 1.024 * MI, 'the node limit moves the budget');
  assert.equal(base - nodeAllocatableBytes(script(10000, 1500, 2)), 500 * MI, 'the eviction threshold lowers it');
});

test('a setup script that no longer states the node size, or has more nodes, is refused', () => {
  assert.throws(() => nodeAllocatableBytes('k3d cluster create x'), /no longer sets --servers-memory/);
  const script = 'k3d cluster create x --servers-memory 4096m --k3s-arg eviction-hard=memory.available<1Gi --k3s-arg system-reserved=memory=1Gi';
  assert.doesNotThrow(() => nodeAllocatableBytes(script));
  assert.throws(() => nodeAllocatableBytes(`${script} --agents 2`), /more than one node/);
});

test('an ApplicationSet becomes one Application per element of its generators', () => {
  const set = {
    kind: 'ApplicationSet',
    spec: {
      generators: [{ matrix: { generators: [{ list: { elements: [{ service: 'a' }, { service: 'b' }] } }, { git: { revision: 'osaan-dev-images', files: [{ path: 'images.yaml' }] } }] } }],
      template: {
        metadata: { name: '{{.service}}' },
        spec: { source: { path: 'charts/x', helm: { valueFiles: ['/values/{{.service}}.yaml'], parameters: [{ name: 'image.tag', value: '{{ index .images .service }}' }] } } },
      },
    },
  };
  const apps = applicationsIn([set, { kind: 'Application', metadata: { name: 'plain' } }, { kind: 'ConfigMap' }]);
  assert.deepEqual(apps.map((a) => a.metadata.name), ['a', 'b', 'plain']);
  assert.deepEqual(apps[1].spec.source.helm.valueFiles, ['/values/b.yaml']);
  assert.equal(apps[0].spec.source.helm.parameters[0].value, 'placeholder');
});

test('an ApplicationSet template the budget cannot expand is refused, not guessed', () => {
  const set = (name) => ({ kind: 'ApplicationSet', spec: { generators: [{ list: { elements: [{ service: 'a' }] } }], template: { metadata: { name } } } });
  assert.throws(() => applicationsIn([set('{{.missing}}')]), /no generator gives/);
  assert.throws(() => applicationsIn([set('{{ .service | upper }}')]), /does not expand/);
  assert.throws(() => applicationsIn([{ kind: 'ApplicationSet', spec: { generators: [{ clusters: {} }], template: {} } }]), /not supported/);
});

const osaan = 'https://github.com/MiguelSombrero/osaan.git';

test("a service's pod is rendered from its chart and the environment's values", async () => {
  const source = {
    repoURL: osaan,
    path: 'charts/osaan-app',
    helm: { valueFiles: ['/environments/osaan-dev/app-defaults/java-service.yaml', '/environments/osaan-dev/values/employee-service.yaml'], parameters: [{ name: 'image.tag', value: 'abc', forceString: true }] },
  };
  const [pod] = podsOf(await renderSource(source, { namespace: 'osaan-dev', name: 'employee-service' }));
  assert.equal(pod.name, 'employee-service-dep');
  assert.ok(pod.bytes > 0 && pod.missing.length === 0);
});

test('a Kustomize directory and a plain directory are rendered as ArgoCD does', async () => {
  const root = mkdtempSync(join(tmpdir(), 'memory-budget-test-'));
  try {
    mkdirSync(join(root, 'kust'));
    mkdirSync(join(root, 'plain/nested'), { recursive: true });
    const app = (name, memory) => `apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: ${name}\nspec:\n  replicas: 1\n  template:\n    spec:\n      containers:\n        - name: c\n          resources:\n            requests:\n              memory: ${memory}\n`;
    writeFileSync(join(root, 'kust/deployment.yaml'), app('app', '10Mi'));
    writeFileSync(join(root, 'kust/kustomization.yaml'), 'resources:\n  - deployment.yaml\npatches:\n  - target:\n      kind: Deployment\n    patch: |-\n      - op: replace\n        path: /spec/template/spec/containers/0/resources/requests/memory\n        value: 20Mi\ngenerators:\n  - ksops-generator.yaml\n');
    writeFileSync(join(root, 'kust/ksops-generator.yaml'), 'apiVersion: viaduct.ai/v1\nkind: ksops\nmetadata:\n  name: s\nfiles:\n  - ./s.enc.yaml\n');
    writeFileSync(join(root, 'plain/top.yaml'), `${app('one', '1Mi')}---\n${app('two', '2Mi')}`);
    writeFileSync(join(root, 'plain/nested/deep.yaml'), app('deep', '4Mi'));
    writeFileSync(join(root, 'plain/skipped.yaml'), app('skipped', '8Mi'));
    const total = async (source) => podsOf(await renderSource({ repoURL: osaan, ...source }, { root, namespace: 'n', name: 'x' })).reduce((sum, p) => sum + p.bytes * p.replicas, 0);
    assert.equal(await total({ path: 'kust' }), 20 * MI, 'the patch applies, and the KSOPS generator, which only makes Secrets, is left out');
    assert.equal(await total({ path: 'plain' }), 11 * MI, 'a directory is not recursive unless it says so, and every document of a file counts');
    assert.equal(await total({ path: 'plain', directory: { recurse: true, exclude: 'skipped.yaml' } }), 7 * MI);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a chart downloaded before is used without the network; a source it cannot render is an error', async () => {
  const cache = mkdtempSync(join(tmpdir(), 'memory-budget-cache-'));
  try {
    mkdirSync(join(cache, 'demo-1.0.0/demo'), { recursive: true });
    writeFileSync(join(cache, 'demo-1.0.0/demo/Chart.yaml'), 'apiVersion: v2\nname: demo\nversion: 1.0.0\n');
    assert.equal(await chartDirectory({ repoURL: 'https://charts.invalid', chart: 'demo', targetRevision: '1.0.0' }, cache), join(cache, 'demo-1.0.0/demo'));
    await assert.rejects(chartDirectory({ repoURL: 'oci://registry.invalid/demo', chart: 'demo', targetRevision: '1.0.0' }, cache), /only HTTP Helm repositories/);
    await assert.rejects(renderSource({ repoURL: 'https://github.com/other/repo.git', path: 'x' }, { name: 'ext' }), /list the Application in NO_PODS/);
  } finally {
    rmSync(cache, { recursive: true, force: true });
  }
});

// Stands in for `helm pull`: no caller's pull ends before every caller has found
// the chart missing, and all but the first end only once the first has its chart.
const HELM_STUB = `#!/usr/bin/env node
const { existsSync, mkdirSync, readdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { CALLER, CALLERS, SIGNALS } = process.env;
const waitFor = (done) => {
  for (const end = Date.now() + 20000; !done(); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)) {
    if (Date.now() > end) process.exit(1);
  }
};
writeFileSync(join(SIGNALS, 'pulling-' + CALLER), '');
waitFor(() => readdirSync(SIGNALS).filter((f) => f.startsWith('pulling-')).length === Number(CALLERS));
if (CALLER !== '0') waitFor(() => existsSync(join(SIGNALS, 'first-done')));
const chart = join(process.argv[process.argv.indexOf('--untardir') + 1], 'demo');
mkdirSync(chart);
writeFileSync(join(chart, 'Chart.yaml'), 'apiVersion: v2');
`;

test('calls that find a chart missing at once never remove or replace the one the first put in place', async () => {
  const root = mkdtempSync(join(tmpdir(), 'memory-budget-race-'));
  try {
    const [bin, signals, cache] = ['bin', 'signals', 'cache'].map((name) => join(root, name));
    mkdirSync(bin);
    mkdirSync(signals);
    writeFileSync(join(bin, 'helm'), HELM_STUB);
    chmodSync(join(bin, 'helm'), 0o755);
    // The first caller marks its chart: the mark is gone if anyone replaces the directory.
    const caller = `
      import { writeFileSync } from 'node:fs';
      import { chartDirectory } from ${JSON.stringify(new URL('./lib/render.mjs', import.meta.url).href)};
      const directory = await chartDirectory({ repoURL: 'https://charts.invalid', chart: 'demo', targetRevision: '1.0.0' }, process.env.CACHE);
      if (process.env.CALLER === '0') {
        writeFileSync(directory + '/in-place', '');
        writeFileSync(process.env.SIGNALS + '/first-done', '');
      }
      console.log(directory);
    `;
    const env = { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}`, CACHE: cache, SIGNALS: signals, CALLERS: '3' };
    const results = await Promise.all([0, 1, 2].map((i) =>
      promisify(execFile)(process.execPath, ['--input-type=module', '-e', caller], { env: { ...env, CALLER: String(i) } })));
    const directory = join(cache, 'demo-1.0.0/demo');
    assert.deepEqual(results.map((r) => r.stdout.trim()), [directory, directory, directory]);
    assert.ok(existsSync(join(directory, 'in-place')), 'the chart the first caller got was replaced');
    assert.deepEqual(readdirSync(cache), ['demo-1.0.0'], 'no pull is left behind');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('parallel work keeps its order, and a failure starts nothing new and waits for what runs', async () => {
  const running = new Set();
  let most = 0;
  const started = [];
  const work = async (n) => {
    started.push(n);
    running.add(n);
    most = Math.max(most, running.size);
    // Later items end first.
    await new Promise((resolve) => setTimeout(resolve, 40 - n * 10));
    running.delete(n);
    if (n === 1) throw new Error(`failed ${n}`);
    return n * 2;
  };
  assert.deepEqual(await mapLimit([0, 2, 3], work, 2), [0, 4, 6]);
  assert.equal(most, 2);
  started.length = 0;
  await assert.rejects(mapLimit([0, 1, 2, 3], work, 2), /failed 1/);
  assert.equal(running.size, 0, 'the first item was left running');
  assert.deepEqual(started, [0, 1]);
});
