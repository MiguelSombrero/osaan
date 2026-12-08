// Each app signs in to Valkey as its own ACL user and sees only its own keys.
// The users are declared three times, in valkey-app.yaml, in the apps' values
// and in the encrypted redis-secret, and a mismatch shows only in the cluster.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APP_NAMES, effectiveValues, renderDeployment } from './render-chart.mjs';
import { parseYaml, readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

const valkey = readYaml(root('argocd/apps/valkey-app.yaml')).spec.source.helm.values;
const { auth } = parseYaml(valkey);
const rulesOf = (user) => auth.aclUsers[user].permissions.split(/\s+/);
const passwordKeyOf = (user) => auth.aclUsers[user].passwordKey ?? user;
const appUsers = Object.keys(auth.aclUsers).filter((user) => user !== 'default');

const clients = APP_NAMES.filter((app) => effectiveValues(app).redis.enabled);

test('every app that uses Valkey signs in as a user of its own that the ACL declares', () => {
  assert.ok(clients.length > 0, 'no app uses Valkey');
  const users = clients.map((app) => {
    const { username, usernameEnv, passwordEnv, secretName } = effectiveValues(app).redis;
    const { env } = renderDeployment(app).spec.template.spec.containers[0];
    const variable = (name) => env.find((v) => v.name === name);

    assert.ok(appUsers.includes(username), `${app}: the ACL declares no user "${username}"`);
    assert.equal(variable(usernameEnv)?.value, username, `${app}: ${usernameEnv}`);
    assert.deepEqual(variable(passwordEnv)?.valueFrom.secretKeyRef,
      { name: secretName, key: passwordKeyOf(username) }, `${app}: ${passwordEnv}`);
    assert.equal(secretName, auth.usersExistingSecret, `${app} reads its password from another Secret`);
    return username;
  });
  assert.deepEqual(users.toSorted(), appUsers.toSorted(), 'a user is shared, or no app is its user');
});

test('each user is held to its own key prefix, and default is off', () => {
  assert.ok(rulesOf('default').includes('off'), 'default is on');

  const prefixes = appUsers.map((user) => {
    const rules = rulesOf(user);
    const patterns = rules.filter((rule) => /^(~|%|allkeys)/.test(rule));
    assert.equal(patterns.length, 1, `${user}: one key pattern, not ${patterns.join(' ')}`);
    const prefix = /^~([^*?[\]]+)\*$/.exec(patterns[0])?.[1];
    assert.ok(prefix, `${user}: ${patterns[0]} is not a prefix`);
    // A command category would bring FLUSHALL and the like, which no key pattern stops.
    assert.ok(rules.includes('-@all') && !rules.some((rule) => rule.startsWith('+@') || rule === 'allcommands'),
      `${user}: grant commands one by one, after -@all`);
    return { user, prefix };
  });
  for (const { user, prefix } of prefixes) {
    const overlap = prefixes.find((other) => other.user !== user && other.prefix.startsWith(prefix));
    assert.equal(overlap, undefined, `${user}'s keys include ${overlap?.user}'s`);
  }
});

test('redis-secret holds a password for every ACL user', () => {
  const secret = readYamlDocuments(root('environments/osaan-dev/secrets/secrets.enc.yaml'))
    .find((doc) => doc.metadata.name === auth.usersExistingSecret);
  assert.deepEqual(Object.keys(secret.stringData).toSorted(),
    Object.keys(auth.aclUsers).map(passwordKeyOf).toSorted());
});
