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
  assert.deepEqual(files['keycloak-realm-sync-script'], ['ensure-admin.sh', 'seed-users.sh', 'seeded-users.txt']);
  assert.match(adminContainer.command.join(' '), /ensure-admin\.sh.*seed-users\.sh/, 'the init container runs both scripts, the admin first');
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

// The services accept only tokens whose aud holds this (osaan-defaults.yaml), so
// a client that lacks the mapper gets 401 from every service.
test('every client in both realms puts the audience the services require in its access tokens', () => {
  const [defaults] = readYamlDocuments(join(ROOT, 'microservices/osaan-core/src/main/resources/osaan-defaults.yaml'));
  const required = defaults.spring.security.oauth2.resourceserver.jwt.audiences;
  assert.equal(required.length, 1, 'the services require one audience');
  const compose = JSON.parse(readFileSync(join(ROOT, 'keycloak/realms/osaan-realm.json'), 'utf8'));
  for (const [name, clients] of [['the cluster realm', realm.clients], ['the Compose realm', compose.clients]]) {
    assert.ok(clients.length >= 2, `${name} has clients`);
    for (const client of clients) {
      const mappers = (client.protocolMappers ?? []).filter((m) => m.protocolMapper === 'oidc-audience-mapper');
      assert.deepEqual(
        mappers.map((m) => [m.config['included.custom.audience'], m.config['access.token.claim']]),
        [[required[0], 'true']],
        `${client.clientId} in ${name}`,
      );
    }
  }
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

// The seeded users: the ids the services' seed data names. Keycloak's admin API
// gives a user created through it a random id, so the Job's first container
// imports these with their ids before keycloak-config-cli finds them by name.
const seededUsersFile = join(REALM_DIR, 'seeded-users.txt');
const seededUsers = () =>
  readFileSync(seededUsersFile, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.startsWith('#'))
    .map((line) => {
      const [id, username, email] = line.trim().split(/\s+/);
      return { id, username, email };
    });

test('every seeded employee has a user with that keycloak_id, username and email in the file the Job imports', () => {
  const migrations = join(ROOT, 'microservices/employee-service/src/main/resources/db/migration');
  const dataSql = readdirSync(migrations)
    .filter((name) => /^V\d+__seed_/.test(name))
    .map((name) => readFileSync(join(migrations, name), 'utf8'))
    .join('\n');
  const employees = [...dataSql.matchAll(/\('[^']+', '[^']+', '[^']+', '([^']+)', '([^']+)'\)/g)].map((m) => ({ email: m[1], keycloakId: m[2] }));
  assert.ok(employees.length >= 10, 'the seed migration seeds the employees');
  const seeded = seededUsers();
  assert.deepEqual(seeded.map((u) => u.id).sort(), employees.map((e) => e.keycloakId).sort());
  for (const { email, keycloakId } of employees) {
    const user = seeded.find((u) => u.id === keycloakId);
    assert.equal(user.email, email);
    // keycloak-config-cli finds the imported user by this username, so the realm file must agree.
    const declared = realm.users.find((u) => u.username === user.username);
    assert.ok(declared, `${user.username} is a user in the realm file`);
    assert.equal(declared.email, email);
  }
});

// seed-users.sh against a stand-in for kcadm.sh that keeps one realm's users in
// a JSON file. As in Keycloak 26.8, a partial import keeps a user's id, an
// existing username is skipped, and a missing realm answers an error.
const SEEDED_IDS = Object.fromEntries(seededUsers().map((u) => [u.username, u.id]));

function seedUsers(state, check) {
  const dir = mkdtempSync(join(tmpdir(), 'seed-users-'));
  try {
    const stateFile = join(dir, 'state.json');
    writeFileSync(stateFile, JSON.stringify({ calls: [], ...state }));
    const kcadm = join(dir, 'kcadm.mjs');
    writeFileSync(
      kcadm,
      `#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
const state = JSON.parse(readFileSync(${JSON.stringify(stateFile)}, 'utf8'));
const args = process.argv.slice(2);
const option = (flag) => args.flatMap((a, i) => (args[i - 1] === flag ? [a] : []));
const [verb, what] = args;
const realm = option('-r')[0];
state.calls.push([verb, what].join(' '));
const fail = (message) => { process.stderr.write(message + '\\n'); process.exit(1); };
if (verb === 'get' && what === 'realms') console.log(Object.keys(state.realms).join('\\n'));
else if (verb === 'create' && what === 'realms') {
  const name = option('-s').find((s) => s.startsWith('realm=')).slice(6);
  state.realms[name] = [];
} else if (verb === 'get' && what === 'users') {
  const username = option('-q').find((q) => q.startsWith('username=')).slice(9);
  for (const u of state.realms[realm].filter((u) => u.username === username)) console.log(u.id);
} else if (verb === 'delete') {
  state.realms[realm] = state.realms[realm].filter((u) => 'users/' + u.id !== what);
} else if (verb === 'create' && what === 'partialImport') {
  if (!state.realms[realm]) fail('Realm not found');
  const body = JSON.parse(readFileSync(option('-f')[0], 'utf8'));
  if (body.ifResourceExists !== 'SKIP') fail('would overwrite');
  for (const u of body.users) if (!state.realms[realm].some((e) => e.username === u.username)) state.realms[realm].push(u);
} else if (verb !== 'config') fail('unexpected kcadm call: ' + args.join(' '));
writeFileSync(${JSON.stringify(stateFile)}, JSON.stringify(state));
`,
    );
    chmodSync(kcadm, 0o755);
    const run = () => {
      let status = 0;
      let stderr = '';
      try {
        execFileSync('sh', [join(REALM_DIR, 'seed-users.sh')], {
          env: { PATH: process.env.PATH, KCADM: kcadm, SEEDED_USERS: seededUsersFile, KEYCLOAK_URL: 'http://keycloak', ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'permanent' },
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (error) {
        status = error.status;
        stderr = String(error.stderr);
      }
      const after = JSON.parse(readFileSync(stateFile, 'utf8'));
      return { status, stderr, realms: after.realms, calls: after.calls };
    };
    return check(run);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const idsIn = (users) => Object.fromEntries(users.map((u) => [u.username, u.id]));
const mutations = (calls) => calls.filter((c) => /^(delete|create realms)/.test(c));

test('a missing osaan realm is created with the seeded users and their ids, and a second run changes nothing', () => {
  seedUsers({ realms: { master: [] } }, (run) => {
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    assert.deepEqual(idsIn(first.realms.osaan), SEEDED_IDS);

    const second = run();
    assert.equal(second.status, 0, second.stderr);
    assert.deepEqual(second.realms, first.realms);
    assert.deepEqual(mutations(second.calls.slice(first.calls.length)), []);
  });
});

test('a seeded user with another id is recreated with the seed\'s id, and every other user is left alone', () => {
  const kept = { id: SEEDED_IDS.anna, username: 'anna', email: 'anna.korhonen@example.com', marker: 'not recreated' };
  const madeInConsole = { id: 'ffffffff-0000-4000-a000-000000000001', username: 'made-in-console' };
  const wrong = { id: 'deadbeef-0000-4000-a000-000000000002', username: 'mikko' };
  seedUsers({ realms: { master: [], osaan: [kept, wrong, madeInConsole] } }, (run) => {
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    const users = result.realms.osaan;
    assert.deepEqual(idsIn(users), { ...SEEDED_IDS, 'made-in-console': madeInConsole.id });
    assert.deepEqual(users.find((u) => u.username === 'anna'), kept);
    assert.deepEqual(result.calls.filter((c) => c.startsWith('delete')), [`delete users/${wrong.id}`]);
  });
});
