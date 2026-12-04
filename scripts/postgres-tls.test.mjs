// Every client of osaan-db verifies the server's certificate: cert-manager
// issues it from the cluster CA that the trust Bundle publishes, CloudNativePG
// serves it, and the apps connect with verification on. A name, a CA or a
// setting that does not match fails only in the cluster, as a TLS error at
// the first connection or, for a renewal, months later.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';
import { renderDeployment, SERVICES } from './render-chart.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ENVIRONMENT = join(ROOT, 'environments/osaan-dev');

const cluster = readYamlDocuments(join(ENVIRONMENT, 'platform/postgres/postgres.yaml')).find((d) => d.kind === 'Cluster');
const certificate = readYamlDocuments(join(ENVIRONMENT, 'platform/postgres/server-certificate.yaml')).find((d) => d.kind === 'Certificate');
const issuers = readYamlDocuments(join(ENVIRONMENT, 'platform/certificate/selfsigned-issuer.yaml'));
const bundle = readYamlDocuments(join(ENVIRONMENT, 'platform/certificate/osaan-ca-bundle.yaml')).find((d) => d.kind === 'Bundle');
const keycloak = readYaml(join(ENVIRONMENT, 'platform/keycloak/keycloak.yaml'));
const appValues = (app) => readYaml(join(ENVIRONMENT, 'values', `${app}.yaml`));

test('the server certificate is issued by the CA that the Bundle publishes, and CloudNativePG serves it', () => {
  const issuer = issuers.find((d) => d.kind === 'ClusterIssuer' && d.metadata.name === certificate.spec.issuerRef.name);
  assert.ok(issuer?.spec.ca, `${certificate.spec.issuerRef.name} is a CA issuer`);
  assert.equal(bundle.spec.sources.length, 1);
  assert.equal(issuer.spec.ca.secretName, bundle.spec.sources[0].secret.name, 'the Bundle publishes the issuing CA');

  assert.equal(certificate.metadata.namespace, cluster.metadata.namespace);
  assert.deepEqual(cluster.spec.certificates, {
    serverTLSSecret: certificate.spec.secretName,
    serverCASecret: certificate.spec.secretName,
  });
  assert.ok(certificate.spec.usages.includes('server auth'));
});

test('the Secret is labelled for reload, so that a renewed certificate reaches the running server', () => {
  // Without the label, the instance keeps the expired certificate until it is restarted by hand.
  assert.equal(certificate.spec.secretTemplate?.labels?.['cnpg.io/reload'], '');
});

test('the certificate names every host that a client connects to', () => {
  const hosts = new Set();
  for (const app of SERVICES) hosts.add(renderDeployment(app).spec.template.spec.containers[0].env.find((e) => e.name === 'POSTGRESQL_HOST').value);
  const ui = renderDeployment('osaan-ui', { chart: 'osaan-ui', set: ['postgres.enabled=true'] });
  hosts.add(ui.spec.template.spec.containers[0].env.find((e) => e.name === 'POSTGRESQL_HOST').value);
  hosts.add(keycloak.spec.db.host);
  for (const host of hosts) {
    assert.ok(certificate.spec.dnsNames.includes(host), `${host} is in the certificate's dnsNames`);
  }
});

for (const app of SERVICES) {
  test(`${app} connects with sslmode=verify-full against the JVM truststore the Bundle fills`, () => {
    const params = new URLSearchParams(appValues(app).configMap.data.POSTGRES_URL_PARAMS);
    assert.equal(params.get('sslmode'), 'verify-full');
    // pgjdbc ignores the JVM truststore for verification, unless told to use it.
    assert.equal(params.get('sslfactory'), 'org.postgresql.ssl.DefaultJavaSSLFactory');
  });
}
