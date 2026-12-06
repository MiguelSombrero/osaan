// The cluster CA is published to osaan-dev by one trust-manager Bundle, and every
// app that calls Keycloak over https reads it from there: the services as a Java
// truststore, the UI backends as NODE_EXTRA_CA_CERTS. The Bundle, the CA's
// Secret, the charts and the environment values name one another, and a
// mismatch shows only in the cluster, as a TLS error at sign-in.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseYaml, readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';
import { APP_NAMES, effectiveValues, renderDeployment, SERVICES, valueFiles } from './render-chart.mjs';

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

test('the Bundle goes to osaan-dev, where the apps run', () => {
  const { matchLabels } = bundle.spec.target.namespaceSelector;
  assert.deepEqual(matchLabels, { 'kubernetes.io/metadata.name': 'osaan-dev' });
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
  test(`${app} verifies Keycloak's certificate against the Bundle's PEM`, () => {
    const data = appValues(app).configMap.data;
    assert.equal(data.NODE_EXTRA_CA_CERTS, `${appValues(app).trustBundle.mountPath}/${bundle.spec.target.configMap.key}`);
  });
}

test('no chart or environment values turn off certificate checks', () => {
  const files = [
    join(ROOT, 'charts/osaan-app/values.yaml'),
    ...new Set(APP_NAMES.flatMap(valueFiles)),
  ];
  for (const file of files) {
    assert.equal(JSON.stringify(readYaml(file)).includes('NODE_TLS_REJECT_UNAUTHORIZED'), false, file);
  }
});
