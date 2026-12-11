// `.local` is reserved for mDNS and `.dev` is HSTS-preloaded: the hosts are
// `<service>.<environment>.test` (RFC 6761), and the files that name them must
// agree. Staging's three share the cluster's ingress, certificate and CoreDNS
// with dev's ten; Keycloak stays at keycloak.dev.test.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DEV = join(ROOT, 'environments/osaan-dev');
const STAGING = join(ROOT, 'environments/osaan-staging');

const HOSTS = ['osaan', 'admin', 'keycloak', 'argocd', 'kiali', 'grafana', 'jaeger', 'prometheus', 'rabbit', 'mail']
  .map((service) => `${service}.dev.test`)
  .sort();

const STAGING_HOSTS = ['osaan', 'admin', 'mail'].map((service) => `${service}.staging.test`).sort();
const KEYCLOAK = 'keycloak.dev.test';

const yamlFiles = (dir, environment = DEV) =>
  readdirSync(join(environment, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.ya?ml$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
const urlHosts = (text) => [...text.matchAll(/\bhttps?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]);
const sorted = (hosts) => [...new Set(hosts)].sort();

test('the Gateway serves exactly the ten dev hosts and staging’s three', () => {
  const gateways = yamlFiles('gateway').flatMap(readYamlDocuments).filter((d) => d.kind === 'Gateway');
  assert.deepEqual(sorted(gateways.flatMap((g) => g.spec.listeners.map((l) => l.hostname))), sorted([...HOSTS, ...STAGING_HOSTS]));
});

test('the HTTPRoutes of each environment name only its hosts', () => {
  const routes = (dir, environment) => yamlFiles(dir, environment).flatMap(readYamlDocuments).filter((d) => d.kind === 'HTTPRoute');
  assert.deepEqual(sorted(routes('gateway', DEV).flatMap((r) => r.spec.hostnames)), HOSTS);
  assert.deepEqual(sorted([...routes('platform', STAGING), ...routes('routes', STAGING)].flatMap((r) => r.spec.hostnames)), STAGING_HOSTS);
});

test('the certificate covers exactly the dev and staging hosts', () => {
  const certificate = readYaml(join(DEV, 'platform/certificate/osaan-certificate.yaml'));
  assert.deepEqual(sorted(certificate.spec.dnsNames), sorted([...HOSTS, ...STAGING_HOSTS]));
});

test('the CoreDNS override rewrites only dev and staging hosts', () => {
  const text = readFileSync(join(DEV, 'coredns/coredns-custom.yaml'), 'utf8');
  const hosts = [...text.matchAll(/rewrite name exact (\S+) /g)].map((m) => m[1]);
  assert.ok(hosts.length >= 3);
  for (const host of hosts) assert.ok([...HOSTS, ...STAGING_HOSTS].includes(host), `${host} is a dev or staging host`);
  for (const host of STAGING_HOSTS) assert.ok(hosts.includes(host), `${host} is rewritten, for the pods that follow a sign-in to it`);
});

test('the realm redirects sign-in and sign-out only to dev hosts', () => {
  const realm = readYaml(join(DEV, 'keycloak-realm/osaan-realm.yaml'));
  const urls = realm.clients.flatMap((c) => [...c.redirectUris, ...c.webOrigins, c.attributes['post.logout.redirect.uris']]);
  assert.ok(urls.length >= 6);
  for (const host of urlHosts(urls.join('\n'))) assert.ok(HOSTS.includes(host), `${host} is a dev host`);
});

test('every URL in the values, the app defaults and the platform is a dev host or cluster-internal', () => {
  const files = ['values', 'app-defaults', 'platform'].flatMap((dir) => yamlFiles(dir));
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

test('staging’s realm redirects sign-in and sign-out only to staging hosts', () => {
  const realm = readYaml(join(STAGING, 'keycloak-realm/osaan-staging-realm.yaml'));
  const urls = realm.clients.flatMap((c) => [...c.redirectUris, ...c.webOrigins, c.attributes['post.logout.redirect.uris']]);
  assert.ok(urls.length >= 6);
  for (const host of urlHosts(urls.join('\n'))) assert.ok(STAGING_HOSTS.includes(host), `${host} is a staging host`);
});

test('every URL in staging’s values is a staging host, Keycloak’s or cluster-internal, and none names dev’s namespace or realm', () => {
  const files = yamlFiles('values', STAGING);
  const text = files.map((f) => readFileSync(f, 'utf8')).join('\n');
  const named = urlHosts(text).filter((h) => /\.(local|test)$/.test(h) && !h.endsWith('.svc.cluster.local'));
  assert.ok(named.length >= 5);
  for (const host of named) assert.ok([...STAGING_HOSTS, KEYCLOAK].includes(host), `${host} is a staging host`);
  assert.doesNotMatch(text, /osaan-dev|\/realms\/osaan(?!-staging)/);
});
