// osaan-db runs under CloudNativePG (iteration 4 task 06): one Cluster on a
// pinned PostgreSQL 18 image with the two databases and users, passwords from
// SOPS secrets, no backups, and everything that connects follows its service
// and secret names.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';
import { renderDeployment, SERVICES } from './render-chart.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ENVIRONMENT = join(ROOT, 'environments/osaan-dev');
const text = (file) => readFileSync(join(ROOT, file), 'utf8');

const [cluster, keycloakDatabase, ...rest] = readYamlDocuments(join(ENVIRONMENT, 'platform/postgres/postgres.yaml'));
const secretsDir = join(ENVIRONMENT, 'secrets');
const secrets = readdirSync(secretsDir)
  .filter((f) => f.endsWith('.enc.yaml'))
  .flatMap((f) => readYamlDocuments(join(secretsDir, f)))
  .filter((d) => d.kind === 'Secret');
const secret = (name, namespace) => secrets.find((s) => s.metadata.name === name && s.metadata.namespace === namespace);

test('osaan-db is a CloudNativePG Cluster, with its Keycloak database beside it and nothing else', () => {
  assert.deepEqual(rest, []);
  assert.equal(cluster.apiVersion, 'postgresql.cnpg.io/v1');
  assert.equal(cluster.kind, 'Cluster');
  assert.equal(cluster.metadata.name, 'osaan-db');
  assert.equal(cluster.metadata.namespace, 'osaan-dev');
});

test('the Cluster runs PostgreSQL 18 from a pinned image and declares no backups', () => {
  assert.match(cluster.spec.imageName, /^ghcr\.io\/cloudnative-pg\/postgresql:18\.\d+-[a-z]+-[a-z]+$/, 'an exact PostgreSQL 18 minor');
  assert.equal(Object.hasOwn(cluster.spec, 'backup'), false, 'spec.backup must be omitted');
  assert.equal(Object.hasOwn(cluster.spec, 'plugins'), false, 'no backup plugin');
  assert.equal(Object.hasOwn(cluster.spec, 'externalClusters'), false, 'nothing is restored or replicated');
  assert.equal(cluster.spec.instances, 1);
  assert.equal(cluster.spec.resources.requests.memory, '128Mi');
});

test('the database pods stay outside the sidecar mesh', () => {
  assert.equal(cluster.spec.inheritedMetadata.labels['sidecar.istio.io/inject'], 'false');
});

test('osaan-db belongs to osaan-user, keycloakdb to keycloakuser, and each user\'s password is a SOPS secret', () => {
  const { initdb } = cluster.spec.bootstrap;
  assert.equal(initdb.database, 'osaan-db');
  assert.equal(initdb.owner, 'osaan-user');
  assert.equal(initdb.secret.name, 'osaan-db-osaan-user');

  const roles = cluster.spec.managed.roles;
  assert.deepEqual(roles.map((r) => r.name), ['keycloakuser']);
  assert.equal(roles[0].login, true);
  assert.equal(roles[0].passwordSecret.name, 'osaan-db-keycloakuser');

  assert.equal(keycloakDatabase.kind, 'Database');
  assert.equal(keycloakDatabase.metadata.namespace, 'osaan-dev');
  assert.deepEqual(keycloakDatabase.spec, { name: 'keycloakdb', owner: 'keycloakuser', cluster: { name: 'osaan-db' } });

  const generator = text('environments/osaan-dev/secrets/ksops-generator.yaml');
  for (const name of ['osaan-db-osaan-user', 'osaan-db-keycloakuser']) {
    const found = secret(name, 'osaan-dev');
    assert.ok(found, `${name} is a SOPS secret in osaan-dev`);
    assert.equal(found.type, 'kubernetes.io/basic-auth', name);
    assert.deepEqual(Object.keys(found.stringData).sort(), ['password', 'username'], `${name} holds the basic-auth keys`);
    assert.match(found.stringData.password, /^ENC\[/, `${name}'s password is encrypted`);
    assert.equal(found.metadata.labels['cnpg.io/reload'], 'true', `${name}: a changed password is applied at once`);
  }
  assert.match(generator, /\.\/postgres\.enc\.yaml/);
});

test('Keycloak reads its own copy of its user\'s secret from the keycloak namespace, through the read-write service', () => {
  const copy = secret('osaan-db-keycloakuser', 'keycloak');
  assert.ok(copy, 'the secret exists in the keycloak namespace');
  assert.equal(copy.type, 'kubernetes.io/basic-auth');
  assert.deepEqual(Object.keys(copy.stringData).sort(), ['password', 'username']);

  const { spec } = readYaml(join(ENVIRONMENT, 'platform/keycloak/keycloak.yaml'));
  assert.equal(spec.db.host, 'osaan-db-rw.osaan-dev.svc');
  assert.equal(spec.db.database, keycloakDatabase.spec.name);
  assert.deepEqual(spec.db.usernameSecret, { name: copy.metadata.name, key: 'username' });
  assert.deepEqual(spec.db.passwordSecret, { name: copy.metadata.name, key: 'password' });
});

test('no External Secrets or PGO resource is left: not the RBAC, the store, the secret copy or PGO\'s secret names', () => {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(dir, entry.name));
      else files.push(join(dir, entry.name));
    }
  };
  for (const dir of ['environments', 'argocd', 'charts']) walk(dir);
  for (const file of files.filter((f) => !f.endsWith('.enc.yaml'))) {
    assert.doesNotMatch(text(file), /external-secrets\.io|ExternalSecret|eso-sa|postgres-operator|crunchydata|pguser|osaan-db-primary|osaan-db-ha\b/, file);
  }
});

test('every service and the User UI get host, database and credentials that the Cluster serves', () => {
  const apps = [...SERVICES.map((app) => [app]), ['osaan-ui', { chart: 'osaan-ui', set: ['postgres.enabled=true'] }]];
  for (const [app, options] of apps) {
    const deployment = renderDeployment(app, options);
    const env = Object.fromEntries(deployment.spec.template.spec.containers[0].env.map((e) => [e.name, e]));
    assert.equal(env.POSTGRESQL_HOST.value, 'osaan-db-rw', `${app} connects to the read-write service`);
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

test('Compose and the services\' Testcontainers run the PostgreSQL major.minor the Cluster runs', () => {
  const [, version] = cluster.spec.imageName.match(/:(\d+\.\d+)-/);
  assert.match(text('docker-compose.yaml'), new RegExp(`^\\s+image: postgres:${version.replace('.', '\\.')}-alpine\\s*$`, 'm'));
  for (const service of SERVICES) {
    const dir = join(ROOT, 'microservices', service, 'src/test/java');
    const found = [];
    const walk = (d) => {
      for (const entry of readdirSync(d, { withFileTypes: true })) {
        if (entry.isDirectory()) walk(join(d, entry.name));
        else if (entry.name === 'TestcontainersConfiguration.java') found.push(readFileSync(join(d, entry.name), 'utf8'));
      }
    };
    walk(dir);
    assert.equal(found.length, 1, service);
    assert.match(found[0], new RegExp(`new PostgreSQLContainer\\("postgres:${version.replace('.', '\\.')}-alpine"\\)`), service);
  }
});
