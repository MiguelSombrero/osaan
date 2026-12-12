// Cross-file agreements that would show only as a 404 or a failed handshake.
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

// Staging's routes are in its own namespace, on the listeners the cluster's one Gateway has for them.
const gatewayResources = [...documents(GATEWAY_DIR), ...documents('environments/osaan-staging/platform/routes'), ...documents('environments/osaan-staging/routes')];
const gateways = gatewayResources.filter((d) => d.kind === 'Gateway' && d.apiVersion.startsWith('gateway.networking.k8s.io/'));
const routes = gatewayResources.filter((d) => d.kind === 'HTTPRoute');

const smokeHosts = [...readFileSync(join(ROOT, 'e2e/tests/smoke/smoke.spec.ts'), 'utf8').matchAll(/host:\s*"([^"]+)"/g)].map((m) => m[1]);
const coreDnsText = readFileSync(join(ROOT, 'environments/osaan-dev/coredns/coredns-custom.yaml'), 'utf8');
const coreDnsHosts = [...coreDnsText.matchAll(/rewrite name exact (\S+) istio-ingressgateway/g)].map((m) => m[1]);

// The provisioned Deployment and Service take the Gateway's name override, and
// CoreDNS sends the hosts the services call (keycloak.dev.test) to that Service.
test('the Gateway is provisioned under the name CoreDNS rewrites the hosts to', () => {
  assert.equal(gateways.length, 1);
  const targets = new Set([...coreDnsText.matchAll(/rewrite name exact \S+ (\S+) answer/g)].map((m) => m[1]));
  assert.deepEqual([...targets], [`${gateways[0].metadata.annotations['gateway.istio.io/name-override']}.${gateways[0].metadata.namespace}.svc.cluster.local`]);
});

test('every host the cluster serves has a listener', () => {
  const listenerHosts = gateways[0].spec.listeners.map((l) => l.hostname);
  assert.ok(smokeHosts.length >= 10, 'the smoke test hosts are found');
  for (const host of [...smokeHosts, ...coreDnsHosts]) assert.ok(listenerHosts.includes(host), `${host} has a listener`);
  assert.equal(new Set(listenerHosts).size, listenerHosts.length, 'one listener per host');
});

const certificates = documents('environments/osaan-dev/platform/certificate').filter((d) => d.kind === 'Certificate' && d.metadata.namespace === gateways[0].metadata.namespace);

// A browser sends one host's request down another's open HTTP/2 connection when that
// connection's certificate covers both, and the Gateway answers 404.
test('each HTTPS listener terminates TLS with a certificate for its host and no other', () => {
  const https = gateways[0].spec.listeners.filter((l) => l.protocol === 'HTTPS');
  assert.ok(https.length >= 4);
  for (const l of https) {
    assert.equal(l.tls.certificateRefs.length, 1, l.hostname);
    const certificate = certificates.find((c) => c.spec.secretName === l.tls.certificateRefs[0].name);
    assert.ok(certificate, `${l.hostname}: the secret is issued beside the Gateway, so no ReferenceGrant`);
    assert.deepEqual(certificate.spec.dnsNames, [l.hostname]);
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
