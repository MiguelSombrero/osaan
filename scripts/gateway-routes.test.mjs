// Ingress is the Kubernetes Gateway API (iteration 4 task 05): one Gateway
// with a listener for every host the cluster serves, one HTTPRoute for every
// listener, and none of Istio's own Gateway, VirtualService or Sidecar left.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const GATEWAY_DIR = 'environments/osaan-dev/gateway';

const filesUnder = (dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.ya?ml$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
const documents = (dir) => filesUnder(dir).flatMap(readYamlDocuments);

const gatewayResources = documents(GATEWAY_DIR);
const gateways = gatewayResources.filter((d) => d.kind === 'Gateway' && d.apiVersion.startsWith('gateway.networking.k8s.io/'));
const routes = gatewayResources.filter((d) => d.kind === 'HTTPRoute');

// Every hostname a browser or test reaches through the ingress gateway, from the
// places that list them.
const smokeHosts = [...readFileSync(join(ROOT, 'e2e/tests/smoke/smoke.spec.ts'), 'utf8').matchAll(/host:\s*"([^"]+)"/g)].map((m) => m[1]);
const coreDnsHosts = [...readFileSync(join(ROOT, 'environments/osaan-dev/coredns/coredns-custom.yaml'), 'utf8').matchAll(/rewrite name exact (\S+) istio-ingressgateway/g)].map((m) => m[1]);

test('one Gateway API Gateway of the istio class serves the ingress', () => {
  assert.equal(gateways.length, 1);
  const [gateway] = gateways;
  assert.equal(gateway.metadata.namespace, 'istio-system');
  assert.equal(gateway.spec.gatewayClassName, 'istio');
  // The provisioned Deployment and Service keep the name the smoke tests, the
  // CoreDNS override and the common failures use.
  assert.equal(gateway.metadata.annotations['gateway.istio.io/name-override'], 'istio-ingressgateway');
});

test('every host the cluster serves has a listener', () => {
  const listenerHosts = gateways[0].spec.listeners.map((l) => l.hostname);
  assert.ok(smokeHosts.length >= 10, 'the smoke test hosts are found');
  for (const host of [...smokeHosts, ...coreDnsHosts]) assert.ok(listenerHosts.includes(host), `${host} has a listener`);
  assert.equal(new Set(listenerHosts).size, listenerHosts.length, 'one listener per host');
});

test('every HTTPS listener terminates TLS with the cluster certificate', () => {
  const https = gateways[0].spec.listeners.filter((l) => l.protocol === 'HTTPS');
  assert.ok(https.length >= 4);
  for (const l of https) {
    assert.equal(l.port, 443, l.hostname);
    assert.equal(l.tls.mode, 'Terminate', l.hostname);
    assert.deepEqual(l.tls.certificateRefs.map((r) => r.name), ['osaan-certificate'], l.hostname);
  }
});

test('every listener has an HTTPRoute for its host that attaches to the Gateway and names a backend', () => {
  const [gateway] = gateways;
  for (const { hostname, name: listener, allowedRoutes } of gateway.spec.listeners) {
    const matching = routes.filter((r) => r.spec.hostnames?.includes(hostname));
    assert.equal(matching.length, 1, `${hostname} has one HTTPRoute`);
    const [route] = matching;
    const parent = route.spec.parentRefs.find((p) => p.name === gateway.metadata.name && p.namespace === 'istio-system');
    assert.ok(parent, `${route.metadata.name} attaches to the Gateway`);
    assert.equal(parent.sectionName, listener, `${route.metadata.name} names its listener`);
    // A route in another namespace attaches only where the listener allows it.
    const allowed = allowedRoutes.namespaces;
    const namespace = route.metadata.namespace;
    if (namespace !== 'istio-system') {
      assert.equal(allowed.from, 'Selector', `${hostname} lets other namespaces in by selector`);
      const names = allowed.selector.matchExpressions.find((e) => e.key === 'kubernetes.io/metadata.name').values;
      assert.ok(names.includes(namespace), `${hostname} allows routes from ${namespace}`);
    }
    for (const rule of route.spec.rules) {
      assert.ok(rule.backendRefs.length > 0, `${route.metadata.name} has a backend`);
      for (const backend of rule.backendRefs) assert.equal(backend.namespace, undefined, 'a backend is in its route’s namespace, so no ReferenceGrant');
    }
  }
  const hosts = new Set(gateway.spec.listeners.map((l) => l.hostname));
  for (const route of routes) for (const h of route.spec.hostnames) assert.ok(hosts.has(h), `${h} has a listener`);
});

test('no Istio Gateway, VirtualService or Sidecar is left in the repository', () => {
  const problems = [];
  for (const dir of ['environments', 'charts', 'argocd']) {
    for (const file of filesUnder(dir)) {
      for (const kind of ['Gateway', 'VirtualService', 'Sidecar']) {
        const text = readFileSync(file, 'utf8');
        if (new RegExp(`^apiVersion: networking\\.istio\\.io/\\S+\\s*\\nkind: ${kind}$`, 'm').test(text)) problems.push(`${file} declares an Istio ${kind}`);
      }
    }
  }
  assert.deepEqual(problems, []);
});
