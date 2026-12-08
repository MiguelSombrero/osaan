// The cluster CA is published by one trust-manager Bundle, and whatever verifies
// a certificate it signed reads it from there: the services as a Java
// truststore, the UI backends as NODE_EXTRA_CA_CERTS, Keycloak as a PEM file.
// The Bundle, the CA's Secret, the charts and the environment values name one
// another, and a mismatch shows only in the cluster, as a TLS error.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseYaml, readYamlDocuments } from './test-support/read-yaml.mjs';
import { effectiveValues, renderDeployment, SERVICES } from './render-chart.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ENVIRONMENT = join(ROOT, 'environments/osaan-dev');
// The apps whose backend signs in at Keycloak.
const UI_BACKENDS = ['osaan-ui', 'osaan-admin-backend'];

const certificates = readYamlDocuments(join(ENVIRONMENT, 'platform/certificate/selfsigned-issuer.yaml'));
const bundle = readYamlDocuments(join(ENVIRONMENT, 'platform/certificate/osaan-ca-bundle.yaml')).find((d) => d.kind === 'Bundle');
const trustManager = readYamlDocuments(join(ROOT, 'argocd/apps/cert-manager-app.yaml')).find((d) => d.metadata.name === 'trust-manager');
// What an app gets: the chart's values with the environment's, as ArgoCD lists them.
const appValues = (app) => effectiveValues(app);

test('the Bundle publishes the CA that signs the gateway certificate, from trust-manager\'s trust namespace', () => {
  const ca = certificates.find((d) => d.kind === 'Certificate' && d.spec.isCA);
  const [source] = bundle.spec.sources;
  assert.equal(bundle.spec.sources.length, 1);
  assert.equal(source.secret.name, ca.spec.secretName);
  // trust-manager reads source Secrets from its trust namespace, cert-manager unless set.
  const values = parseYaml(trustManager.spec.source.helm.values);
  assert.equal(values.app?.trust?.namespace ?? 'cert-manager', ca.metadata.namespace);
});

test('the Bundle goes where it is mounted: osaan-dev, where the apps run, and Keycloak\'s namespace', () => {
  const keycloak = readYamlDocuments(join(ENVIRONMENT, 'platform/keycloak/keycloak.yaml'))[0];
  assert.deepEqual(bundle.spec.target.namespaceSelector, {
    matchExpressions: [{ key: 'kubernetes.io/metadata.name', operator: 'In', values: ['osaan-dev', keycloak.metadata.namespace] }],
  });
});

const mounted = (deployment) => {
  const { volumes, containers } = deployment.spec.template.spec;
  const volume = volumes.find((v) => v.configMap?.name === bundle.metadata.name);
  const mount = containers[0].volumeMounts?.find((m) => m.name === volume?.name);
  return { volume, mount };
};

for (const app of [...SERVICES, ...UI_BACKENDS]) {
  test(`${app} mounts the Bundle's ConfigMap where its values say`, () => {
    const { volume, mount } = mounted(renderDeployment(app));
    assert.ok(volume, `${app} has no volume from ConfigMap ${bundle.metadata.name}`);
    assert.equal(mount.mountPath, appValues(app).trustBundle.mountPath);
    assert.equal(mount.readOnly, true);
  });
}

for (const app of SERVICES) {
  test(`${app} trusts the Bundle's PKCS12 truststore with the password the Bundle sets`, () => {
    const { pkcs12 } = bundle.spec.target.additionalFormats;
    const options = appValues(app).configMap.data.JAVA_TOOL_OPTIONS;
    const { mountPath } = appValues(app).trustBundle;
    assert.match(options, new RegExp(`-Djavax\\.net\\.ssl\\.trustStore=${mountPath}/${pkcs12.key}(\\s|$)`));
    assert.match(options, /-Djavax\.net\.ssl\.trustStoreType=PKCS12(\s|$)/);
    assert.match(options, new RegExp(`-Djavax\\.net\\.ssl\\.trustStorePassword=${pkcs12.password}(\\s|$)`));
  });
}

for (const app of UI_BACKENDS) {
  test(`${app} trusts the Bundle's PEM`, () => {
    const data = appValues(app).configMap.data;
    assert.equal(data.NODE_EXTRA_CA_CERTS, `${appValues(app).trustBundle.mountPath}/${bundle.spec.target.configMap.key}`);
  });
}
