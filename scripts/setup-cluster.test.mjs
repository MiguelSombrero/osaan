// setup-cluster.sh installs PGO and the RabbitMQ cluster operator from their own
// published chart and manifest, at pinned versions, without Operator Lifecycle
// Manager, and gives Image Updater registry credentials only: it writes to the
// cluster, so it needs none for GitHub.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const SCRIPT = readFileSync(new URL('../setup-cluster.sh', import.meta.url), 'utf8');

const OPERATORS = [
  {
    pin: 'PGO_VERSION',
    version: /\d+\.\d+\.\d+/,
    releases: 'https://github.com/CrunchyData/postgres-operator/releases',
    install:
      /^helm upgrade --install pgo oci:\/\/registry\.developers\.crunchydata\.com\/crunchydata\/pgo .*--version "\$\{PGO_VERSION\}"/m,
  },
  {
    pin: 'RABBITMQ_OPERATOR_VERSION',
    version: /v\d+\.\d+\.\d+/,
    releases: 'https://github.com/rabbitmq/cluster-operator/releases',
    install:
      /^kubectl apply .*"https:\/\/github\.com\/rabbitmq\/cluster-operator\/releases\/download\/\$\{RABBITMQ_OPERATOR_VERSION\}\/cluster-operator\.yml"/m,
  },
];

const RETIRED = {
  'operator-sdk': /operator-sdk/i,
  OLM: /\bolm\b|operator-lifecycle-manager/i,
  'operatorhub.io': /operatorhub\.io/i,
};

// What the shell runs: no comment lines, continued lines joined.
const commands = (script) =>
  script
    .replace(/\\\r?\n\s*/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => !line.startsWith('#'))
    .join('\n');

// The lines between the VERSION PINS header and the rule that closes the block.
const pinBlock = (script) => script.split(/^# =+$/m)[2] ?? '';

function operatorProblems(script) {
  const problems = [];
  const run = commands(script);
  for (const { pin, version, releases, install } of OPERATORS) {
    const line = new RegExp(`^${pin}="${version.source}"\\s+# ${releases}$`, 'm');
    if (!line.test(pinBlock(script))) problems.push(`${pin} is not pinned in VERSION PINS with ${releases}`);
    if (!install.test(run)) problems.push(`nothing installs the operator at ${pin}`);
  }
  for (const [name, gone] of Object.entries(RETIRED)) {
    if (gone.test(run)) problems.push(`the script still uses ${name}`);
  }
  return problems;
}

const GOOD = `#!/usr/bin/env bash
# ============================================================
# VERSION PINS
# ============================================================
PGO_VERSION="1.2.3"   # https://github.com/CrunchyData/postgres-operator/releases
RABBITMQ_OPERATOR_VERSION="v4.5.6"   # https://github.com/rabbitmq/cluster-operator/releases
# ============================================================
# --- operators, formerly installed with operator-sdk and OLM ---
helm upgrade --install pgo oci://registry.developers.crunchydata.com/crunchydata/pgo \\
  --version "\${PGO_VERSION}" -n postgres-operator
kubectl apply --server-side -f "https://github.com/rabbitmq/cluster-operator/releases/download/\${RABBITMQ_OPERATOR_VERSION}/cluster-operator.yml"
`;

test('pinned operators installed from their own publications pass', () => {
  assert.deepEqual(operatorProblems(GOOD), []);
});

test('a version written at the install instead of in VERSION PINS is a problem', () => {
  const inline = GOOD.replace('--version "${PGO_VERSION}"', '--version 1.2.3');
  assert.deepEqual(operatorProblems(inline), ['nothing installs the operator at PGO_VERSION']);
  const unpinned = GOOD.replace(/^RABBITMQ_OPERATOR_VERSION=.*\n/m, '');
  assert.match(operatorProblems(unpinned)[0], /RABBITMQ_OPERATOR_VERSION is not pinned/);
});

test('OLM and operator-sdk are problems', () => {
  for (const line of [
    'operator-sdk olm install',
    'for cmd in kubectl operator-sdk; do :; done',
    'kubectl apply -f https://operatorhub.io/install/postgresql.yaml',
  ]) {
    assert.notDeepEqual(operatorProblems(`${GOOD}${line}\n`), [], line);
  }
});

test('setup-cluster.sh installs both operators at pinned versions without OLM or operator-sdk', () => {
  assert.deepEqual(operatorProblems(SCRIPT), []);
});

// k3d starts one server and no agents unless the command says otherwise.
function nodeProblems(script) {
  const create = commands(script).split('\n').filter((line) => line.startsWith('k3d cluster create '));
  if (create.length !== 1) return [`expected one k3d cluster create, found ${create.length}`];
  const problems = [];
  const count = (long, short) =>
    // A short flag may carry its value attached: -a2.
    [...create[0].matchAll(new RegExp(`\\s(?:${long}(?:\\s+|=)|${short}(?:\\s*|=))["']?([^\\s"'=]+)`, 'g'))].map((m) => m[1]);
  if (count('--agents', '-a').some((n) => n !== '0')) problems.push('the cluster has agent nodes');
  if (count('--servers', '-s').some((n) => n !== '1')) problems.push('the cluster has more than one server');
  if (/\s(?:--config|-c)[\s=]/.test(create[0])) problems.push('a config file could add nodes');
  return problems;
}

test('a k3d cluster with agents or several servers is a problem', () => {
  const create = (flags) => `k3d cluster create osaan \\\n  --api-port 6550 \\\n  ${flags}\n`;
  assert.deepEqual(nodeProblems(create('--agents 0')), []);
  assert.deepEqual(nodeProblems(create('--k3s-arg "--disable=traefik@server:*"')), []);
  for (const flags of ['--agents 2', '--agents=1', '-a 2', '-a2', '--agents "${AGENTS}"', '--servers 3', '-s 3', '--config k3d.yaml']) {
    assert.equal(nodeProblems(create(flags)).length, 1, flags);
  }
  assert.match(nodeProblems('echo no cluster\n')[0], /found 0/);
});

test('setup-cluster.sh creates a one-node cluster without agents', () => {
  assert.deepEqual(nodeProblems(SCRIPT), []);
});

test('setup-cluster.sh asks for and creates Docker Hub credentials, no GitHub ones', () => {
  const run = commands(SCRIPT);
  assert.doesNotMatch(run, /GITHUB_(USERNAME|TOKEN)|argocd-image-updater-secret/);
  assert.match(run, /kubectl create secret generic argocd-image-updater-dockerhub /);
  assert.match(run, /\$\{DOCKERHUB_TOKEN\}/);
});
