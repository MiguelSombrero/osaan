// osaan-db runs under CloudNativePG. The Cluster, its Keycloak database, the
// SOPS secrets, Keycloak and every app that connects name one another; a name
// that does not match fails only in the cluster.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';
import { renderDeployment, SERVICES } from './render-chart.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ENVIRONMENT = join(ROOT, 'environments/osaan-dev');

const postgres = readYamlDocuments(join(ENVIRONMENT, 'platform/postgres/postgres.yaml'));
const cluster = postgres.find((d) => d.kind === 'Cluster');
const keycloakDatabase = postgres.find((d) => d.kind === 'Database');
const secretsDir = join(ENVIRONMENT, 'secrets');
const secrets = readdirSync(secretsDir)
  .filter((f) => f.endsWith('.enc.yaml'))
  .flatMap((f) => readYamlDocuments(join(secretsDir, f)))
  .filter((d) => d.kind === 'Secret');
const secret = (name, namespace) => secrets.find((s) => s.metadata.name === name && s.metadata.namespace === namespace);

test('every database user\'s password is a basic-auth SOPS secret beside the Cluster, and the Keycloak database\'s owner is one of its roles', () => {
  const { initdb } = cluster.spec.bootstrap;
  const roles = cluster.spec.managed.roles;
  for (const name of [initdb.secret.name, ...roles.map((r) => r.passwordSecret.name)]) {
    const found = secret(name, cluster.metadata.namespace);
    assert.ok(found, `${name} is a SOPS secret in ${cluster.metadata.namespace}`);
    assert.equal(found.type, 'kubernetes.io/basic-auth', name);
    assert.deepEqual(Object.keys(found.stringData).sort(), ['password', 'username'], `${name} holds the basic-auth keys`);
  }
  assert.equal(keycloakDatabase.metadata.namespace, cluster.metadata.namespace);
  assert.equal(keycloakDatabase.spec.cluster.name, cluster.metadata.name);
  assert.ok(roles.some((r) => r.name === keycloakDatabase.spec.owner && r.login), 'the owner is a role that can log in');
});

test('Keycloak reads its own copy of its user\'s secret from the keycloak namespace, through the read-write service', () => {
  const owner = cluster.spec.managed.roles.find((r) => r.name === keycloakDatabase.spec.owner);
  const copy = secret(owner.passwordSecret.name, 'keycloak');
  assert.ok(copy, 'the secret exists in the keycloak namespace');
  assert.equal(copy.type, 'kubernetes.io/basic-auth');
  assert.deepEqual(Object.keys(copy.stringData).sort(), ['password', 'username']);

  const { spec } = readYaml(join(ENVIRONMENT, 'platform/keycloak/keycloak.yaml'));
  // CloudNativePG names the read-write service after the Cluster.
  assert.equal(spec.db.host, `${cluster.metadata.name}-rw.${cluster.metadata.namespace}.svc`);
  assert.equal(spec.db.database, keycloakDatabase.spec.name);
  assert.deepEqual(spec.db.usernameSecret, { name: copy.metadata.name, key: 'username' });
  assert.deepEqual(spec.db.passwordSecret, { name: copy.metadata.name, key: 'password' });
});

test('every service and the User UI get host, database and credentials that the Cluster serves', () => {
  const apps = [...SERVICES.map((app) => [app]), ['osaan-ui', { chart: 'osaan-ui', set: ['postgres.enabled=true'] }]];
  for (const [app, options] of apps) {
    const deployment = renderDeployment(app, options);
    const env = Object.fromEntries(deployment.spec.template.spec.containers[0].env.map((e) => [e.name, e]));
    assert.equal(env.POSTGRESQL_HOST.value, `${cluster.metadata.name}-rw`, `${app} connects to the read-write service`);
    assert.equal(env.POSTGRES_DB.value, cluster.spec.bootstrap.initdb.database, app);
    for (const [variable, key] of [['POSTGRES_USER', 'username'], ['POSTGRES_PASSWORD', 'password']]) {
      assert.deepEqual(
        env[variable].valueFrom.secretKeyRef,
        { name: cluster.spec.bootstrap.initdb.secret.name, key },
        `${app} ${variable}`,
      );
    }
  }
});
