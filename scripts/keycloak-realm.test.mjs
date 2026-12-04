// Keycloak's realm and admin follow git: a PostSync Job applies them, reading
// the secrets from SOPS. The Job, the realm file, the secrets, the Keycloak
// resource and the Application name one another, and a name that does not
// match fails only in the cluster, when the Job runs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ENVIRONMENT = join(ROOT, 'environments/osaan-dev');
const REALM_DIR = join(ENVIRONMENT, 'keycloak-realm');

const job = readYaml(join(REALM_DIR, 'sync-job.yaml'));
const kustomization = readYaml(join(REALM_DIR, 'kustomization.yaml'));
const realmText = readFileSync(join(REALM_DIR, 'osaan-realm.yaml'), 'utf8');
const realm = readYaml(join(REALM_DIR, 'osaan-realm.yaml'));
const keycloak = readYaml(join(ENVIRONMENT, 'platform/keycloak/keycloak.yaml'));
const application = readYaml(join(ROOT, 'argocd/apps/keycloak-realm-app.yaml'));
const platform = readYaml(join(ROOT, 'argocd/apps/platform-app.yaml'));

const secretsDir = join(ENVIRONMENT, 'secrets');
const secrets = readdirSync(secretsDir)
  .filter((f) => f.endsWith('.enc.yaml'))
  .flatMap((f) => readYamlDocuments(join(secretsDir, f)))
  .filter((d) => d.kind === 'Secret');

const { initContainers, containers, volumes } = job.spec.template.spec;
const [adminContainer] = initContainers;
const [configCli] = containers;
const refs = (container) =>
  container.env.filter((e) => e.valueFrom?.secretKeyRef).map((e) => ({ variable: e.name, ...e.valueFrom.secretKeyRef }));

// The operator generates this one for a new Keycloak, named after the resource.
const OPERATOR_SECRET = `${keycloak.metadata.name}-initial-admin`;

test('every secret the Job reads is a SOPS secret in the keycloak namespace with that key, apart from the operator\'s bootstrap admin', () => {
  for (const container of [adminContainer, configCli]) {
    for (const { variable, name, key } of refs(container)) {
      if (name === OPERATOR_SECRET) {
        assert.equal(container.env.find((e) => e.name === variable).valueFrom.secretKeyRef.optional, true, `${variable} must not block a Keycloak that has no bootstrap admin`);
        continue;
      }
      const found = secrets.find((s) => s.metadata.name === name && s.metadata.namespace === 'keycloak');
      assert.ok(found, `${container.name} ${variable}: ${name} is a SOPS secret in keycloak`);
      assert.ok(key in found.stringData, `${name} holds ${key}`);
    }
  }
});

test('every $(env:NAME) in the realm is filled from a secret key, and the tool fails on a name it cannot fill', () => {
  const names = [...realmText.matchAll(/\$\(env:([A-Z0-9_]+)\)/g)].map((m) => m[1]);
  assert.ok(names.length >= 2, 'the realm has placeholders');
  const provided = new Set(refs(configCli).map((r) => r.variable));
  for (const name of names) assert.ok(provided.has(name), `${name} is not read from a Secret by the Job`);
  const env = Object.fromEntries(configCli.env.map((e) => [e.name, e.value]));
  assert.equal(env.IMPORT_VARSUBSTITUTION_ENABLED, 'true');
  assert.equal(env.IMPORT_VARSUBSTITUTION_UNDEFINEDISERROR, 'true');
});

test('both admin containers sign in to the Keycloak the resource declares, as the admin the secret holds', () => {
  const url = (container) => container.env.find((e) => e.name === 'KEYCLOAK_URL').value;
  // The operator names the Service after the resource and serves plain HTTP on 8080 when httpEnabled.
  assert.equal(url(configCli), `http://${keycloak.metadata.name}-service.${keycloak.metadata.namespace}.svc:${keycloak.spec.http.httpPort}`);
  assert.equal(url(adminContainer), url(configCli));
  assert.equal(keycloak.spec.http.httpEnabled, true);
  assert.equal(keycloak.spec.bootstrapAdmin, undefined, 'the operator generates the temporary admin; the Job replaces it');
  const admin = (container, user, password) =>
    [user, password].map((v) => container.env.find((e) => e.name === v).valueFrom.secretKeyRef);
  assert.deepEqual(admin(configCli, 'KEYCLOAK_USER', 'KEYCLOAK_PASSWORD'), admin(adminContainer, 'ADMIN_USERNAME', 'ADMIN_PASSWORD'));
});

test('the server image the Job runs kcadm from is the server version the operator installs', () => {
  const operator = readFileSync(join(ENVIRONMENT, 'operators/keycloak/kustomization.yaml'), 'utf8').match(/keycloak-k8s-resources\/(\d+\.\d+\.\d+)\//)[1];
  assert.equal(adminContainer.image, `quay.io/keycloak/keycloak:${operator}`);
});

test('the Job runs after every sync, from an Application that follows Keycloak, with the generated ConfigMaps it mounts', () => {
  assert.equal(job.metadata.annotations['argocd.argoproj.io/hook'], 'PostSync');
  assert.equal(job.metadata.annotations['argocd.argoproj.io/hook-delete-policy'], 'BeforeHookCreation', 'the next sync can create the Job again');
  assert.equal(job.metadata.namespace, keycloak.metadata.namespace);
  assert.equal(application.spec.destination.namespace, keycloak.metadata.namespace);
  assert.equal(application.spec.source.path, 'environments/osaan-dev/keycloak-realm');

  const wave = (app) => Number(app.metadata.annotations['argocd.argoproj.io/sync-wave']);
  assert.ok(wave(application) > wave(platform), 'Keycloak (argocd-platform) is up before the Job runs');

  const generated = new Set(kustomization.configMapGenerator.map((g) => g.name));
  const mounted = volumes.map((v) => v.configMap.name);
  assert.deepEqual([...mounted].sort(), [...generated].sort(), 'the hash in a generated name is what makes an edit reach the Job');
  const files = Object.fromEntries(kustomization.configMapGenerator.map((g) => [g.name, g.files]));
  assert.deepEqual(files['keycloak-realm'], ['osaan-realm.yaml']);
  assert.deepEqual(files['keycloak-realm-sync-script'], ['ensure-admin.sh']);
});

test('the Compose realm has the users and roles of the cluster realm', () => {
  const compose = JSON.parse(readFileSync(join(ROOT, 'keycloak/realms/osaan-realm.json'), 'utf8'));
  const user = (u) => ({ username: u.username, email: u.email, firstName: u.firstName, lastName: u.lastName, realmRoles: [...u.realmRoles].sort() });
  const byName = (a, b) => a.username.localeCompare(b.username);
  assert.deepEqual(compose.users.map(user).sort(byName), realm.users.map(user).sort(byName));
  assert.deepEqual(compose.roles.realm, realm.roles.realm);
  const ids = (r) => r.clients.map((c) => c.clientId);
  for (const id of ids(realm)) assert.ok(ids(compose).includes(id), `${id} is a client in the Compose realm too`);
});

// ensure-admin.sh against a stand-in for kcadm.sh that keeps Keycloak's admins
// in a directory, so the branches that only run in the cluster run here.
function ensureAdmin({ users, env = {} }) {
  const dir = mkdtempSync(join(tmpdir(), 'ensure-admin-'));
  try {
    const kcadm = join(dir, 'kcadm.sh');
    writeFileSync(
      kcadm,
      `#!/bin/sh
d=${dir}
case "$1" in
  config) # config credentials --server S --realm R --user U --password P
    while [ $# -gt 0 ]; do case "$1" in --user) u=$2;; --password) p=$2;; esac; shift; done
    grep -qx "$u:$p" "$d/users" || { echo "invalid_grant" >&2; exit 1; } ;;
  create) for a in "$@"; do case "$a" in username=*) echo "\${a#username=}:" >> "$d/users";; esac; done; echo "created" >> "$d/calls" ;;
  set-password) while [ $# -gt 0 ]; do case "$1" in --username) u=$2;; --new-password) p=$2;; esac; shift; done
    sed -i.bak "s/^$u:.*/$u:$p/" "$d/users"; echo "set-password" >> "$d/calls" ;;
  add-roles) echo "add-roles" >> "$d/calls" ;;
  get) for t in $(cat "$d/temporary" 2>/dev/null); do echo "$t"; done ;;
  delete) echo "delete $2" >> "$d/calls"; : > "$d/temporary"; sed -i.bak "/^\${2#users/}:/d" "$d/users" ;;
esac
`,
    );
    chmodSync(kcadm, 0o755);
    writeFileSync(join(dir, 'calls'), '');
    writeFileSync(join(dir, 'users'), users.map(([u, p]) => `${u}:${p}`).join('\n') + '\n');
    writeFileSync(join(dir, 'temporary'), users.filter(([, , temporary]) => temporary).map(([u]) => u).join('\n'));
    let status = 0;
    let stderr = '';
    try {
      execFileSync('sh', [join(REALM_DIR, 'ensure-admin.sh')], {
        env: { PATH: process.env.PATH, KCADM: kcadm, KEYCLOAK_URL: 'http://keycloak', ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'permanent', WAIT_SECONDS: '0', RETRY_SECONDS: '0', ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      status = error.status;
      stderr = String(error.stderr);
    }
    const read = (f) => readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean);
    return { status, stderr, calls: read('calls'), users: read('users') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const BOOTSTRAP = { BOOTSTRAP_USERNAME: 'temp-admin', BOOTSTRAP_PASSWORD: 'generated' };

test('a fresh Keycloak gets the permanent admin from the bootstrap admin, which is then deleted', () => {
  const result = ensureAdmin({ users: [['temp-admin', 'generated', true]], env: BOOTSTRAP });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.calls, ['created', 'set-password', 'add-roles', 'delete users/temp-admin']);
  assert.deepEqual(result.users, ['admin:permanent']);
});

test('a second run changes nothing, with or without the operator\'s Secret still there', () => {
  for (const env of [BOOTSTRAP, {}]) {
    const result = ensureAdmin({ users: [['admin', 'permanent']], env });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.calls, []);
    assert.deepEqual(result.users, ['admin:permanent']);
  }
});

test('a temporary admin that an interrupted run left is deleted, and the permanent admin is kept', () => {
  const result = ensureAdmin({ users: [['admin', 'permanent'], ['temp-admin', 'generated', true]] });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.calls, ['delete users/temp-admin']);
  assert.deepEqual(result.users, ['admin:permanent']);
});

test('no admin can sign in: the Job fails and says which secret to check', () => {
  const result = ensureAdmin({ users: [['admin', 'something-else']], env: BOOTSTRAP });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /keycloak-admin Secret differs from the live password/);
  assert.deepEqual(result.calls, []);
});
