// Keycloak's traffic (iteration 7 task 02): its database connection verifies
// the server, and the apps call it at its in-cluster Service while tokens keep
// the issuer that browsers see. These are agreements between files whose
// breaking would show only in the cluster, as a failed start, a 401, or calls
// that quietly still leave through the ingress gateway.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { effectiveValues, SERVICES } from './render-chart.mjs';
import { readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const ENVIRONMENT = join(fileURLToPath(new URL('..', import.meta.url)), 'environments/osaan-dev');
const keycloak = readYaml(join(ENVIRONMENT, 'platform/keycloak/keycloak.yaml'));
const bundle = readYamlDocuments(join(ENVIRONMENT, 'platform/certificate/osaan-ca-bundle.yaml')).find((d) => d.kind === 'Bundle');
const route = readYamlDocuments(join(ENVIRONMENT, 'gateway/keycloak-route.yaml')).find((d) => d.kind === 'HTTPRoute');
const { realm } = readYaml(join(ENVIRONMENT, 'keycloak-realm/osaan-realm.yaml'));

const { name, namespace } = keycloak.metadata;
// The Service the operator makes for the Keycloak resource
const service = `${name}-service`;
const { httpPort } = keycloak.spec.http;

test('Keycloak verifies osaan-db\'s certificate against the cluster CA mounted into it', () => {
  const properties = keycloak.spec.additionalOptions.find((o) => o.name === 'db-url-properties')?.value ?? '';
  assert.ok(properties.startsWith('?'), 'the properties are appended to the JDBC URL');
  const params = new URLSearchParams(properties.slice(1));
  assert.equal(params.get('sslmode'), 'verify-full');

  const mounted = Object.values(keycloak.spec.truststores ?? {}).map((t) => t.configMap?.name);
  assert.deepEqual(mounted, [bundle.metadata.name], 'the Bundle\'s ConfigMap is mounted');
  // Where the operator mounts a truststore ConfigMap, and the PEM's key in it
  assert.equal(params.get('sslrootcert'), `/opt/keycloak/conf/truststores/configmap-${bundle.metadata.name}/${bundle.spec.target.configMap.key}`);
  const published = bundle.spec.target.namespaceSelector.matchExpressions
    ?.find((e) => e.key === 'kubernetes.io/metadata.name' && e.operator === 'In')?.values;
  assert.ok(published?.includes(namespace), `the Bundle publishes the ConfigMap in ${namespace}`);
});

const issuer = `${keycloak.spec.hostname.hostname}/realms/${realm}`;
const backChannel = `http://${service}.${namespace}.svc:${httpPort}/realms/${realm}`;

test('the back channel is the Keycloak Service that the gateway also routes to', () => {
  const backends = route.spec.rules.flatMap((rule) => rule.backendRefs);
  assert.deepEqual(backends.map((b) => ({ name: b.name, port: b.port })), [{ name: service, port: httpPort }]);
  assert.equal(route.metadata.namespace, namespace);
});

// How each app is told the two addresses
const APPS = [
  ...SERVICES.map((app) => ({ app, issuerKey: 'ISSUER_URI', backKey: 'JWK_SET_URI', back: `${backChannel}/protocol/openid-connect/certs` })),
  { app: 'osaan-ui', issuerKey: 'KEYCLOAK_ISSUER', backKey: 'KEYCLOAK_BACKCHANNEL_URL', back: backChannel },
  { app: 'osaan-admin-backend', issuerKey: 'KEYCLOAK_ISSUER_BASE_URL', backKey: 'KEYCLOAK_BACKCHANNEL_URL', back: backChannel },
];

for (const { app, issuerKey, backKey, back } of APPS) {
  test(`${app} expects the realm's public issuer and calls Keycloak at its Service`, () => {
    const { data } = effectiveValues(app).configMap;
    assert.equal(data[issuerKey], issuer);
    assert.equal(data[backKey], back);
  });
}

// Without it the discovery document the BFFs read in-cluster names the public
// token and key endpoints, and they go on calling those through the gateway.
test('Keycloak names its in-cluster endpoints to an in-cluster caller', () => {
  assert.equal(keycloak.spec.hostname.backchannelDynamic, true);
});
