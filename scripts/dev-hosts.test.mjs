// `.local` is reserved for mDNS and `.dev` is HSTS-preloaded: dev's hosts are
// `<service>.dev.test` (RFC 6761), and the files that name them must agree.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DEV = join(ROOT, 'environments/osaan-dev');

const HOSTS = ['osaan', 'admin', 'keycloak', 'argocd', 'kiali', 'grafana', 'jaeger', 'prometheus', 'rabbit', 'mail']
  .map((service) => `${service}.dev.test`)
  .sort();

const yamlFiles = (dir) =>
  readdirSync(join(DEV, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.ya?ml$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
const urlHosts = (text) => [...text.matchAll(/\bhttps?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]);
const sorted = (hosts) => [...new Set(hosts)].sort();

test('the Gateway serves exactly the ten dev hosts', () => {
  const gateways = yamlFiles('gateway').flatMap(readYamlDocuments).filter((d) => d.kind === 'Gateway');
  assert.deepEqual(sorted(gateways.flatMap((g) => g.spec.listeners.map((l) => l.hostname))), HOSTS);
});

test('the HTTPRoutes name only dev hosts', () => {
  const routes = yamlFiles('gateway').flatMap(readYamlDocuments).filter((d) => d.kind === 'HTTPRoute');
  assert.deepEqual(sorted(routes.flatMap((r) => r.spec.hostnames)), HOSTS);
});

test('the certificate covers exactly the dev hosts', () => {
  const certificate = readYaml(join(DEV, 'platform/certificate/osaan-certificate.yaml'));
  assert.deepEqual(sorted(certificate.spec.dnsNames), HOSTS);
});

test('the CoreDNS override rewrites only dev hosts', () => {
  const text = readFileSync(join(DEV, 'coredns/coredns-custom.yaml'), 'utf8');
  const hosts = [...text.matchAll(/rewrite name exact (\S+) /g)].map((m) => m[1]);
  assert.ok(hosts.length >= 3);
  for (const host of hosts) assert.ok(HOSTS.includes(host), `${host} is a dev host`);
});

test('the realm redirects sign-in and sign-out only to dev hosts', () => {
  const realm = readYaml(join(DEV, 'keycloak-realm/osaan-realm.yaml'));
  const urls = realm.clients.flatMap((c) => [...c.redirectUris, ...c.webOrigins, c.attributes['post.logout.redirect.uris']]);
  assert.ok(urls.length >= 6);
  for (const host of urlHosts(urls.join('\n'))) assert.ok(HOSTS.includes(host), `${host} is a dev host`);
});

test('every URL in the values, the app defaults and the platform is a dev host or cluster-internal', () => {
  const files = ['values', 'app-defaults', 'platform'].flatMap(yamlFiles);
  const hosts = files.flatMap((f) => urlHosts(readFileSync(f, 'utf8')));
  // Service names (`otel-collector.istio-system`) and cluster DNS are not hosts.
  const named = hosts.filter((h) => /\.(local|test)$/.test(h) && !h.endsWith('.svc.cluster.local'));
  assert.ok(named.length >= 5);
  for (const host of named) assert.ok(HOSTS.includes(host), `${host} is a dev host`);
});

test('the issuer the services and the UIs validate is Keycloak’s dev host', () => {
  const defaults = readFileSync(join(ROOT, 'microservices/osaan-core/src/main/resources/osaan-defaults.yaml'), 'utf8');
  const issuers = [
    ...defaults.matchAll(/ISSUER_URI:(https:\/\/[^}]+)/g),
    ...readFileSync(join(DEV, 'app-defaults/java-service.yaml'), 'utf8').matchAll(/ISSUER_URI: (\S+)/g),
    ...readFileSync(join(DEV, 'values/osaan-ui.yaml'), 'utf8').matchAll(/KEYCLOAK_ISSUER: (\S+)/g),
    ...readFileSync(join(DEV, 'values/osaan-admin-backend.yaml'), 'utf8').matchAll(/KEYCLOAK_ISSUER_BASE_URL: (\S+)/g),
  ].map((m) => m[1]);
  assert.equal(issuers.length, 4);
  for (const issuer of issuers) assert.equal(issuer, 'https://keycloak.dev.test/realms/osaan');
});
