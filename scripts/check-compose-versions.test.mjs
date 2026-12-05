import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeServices, findProblems } from './check-compose-versions.mjs';

const FILES = {
  'environments/osaan-dev/platform/postgres/postgres.yaml': [
    'spec:',
    '  imageName: ghcr.io/cloudnative-pg/postgresql:17.2-minimal-trixie',
  ].join('\n'),
  'environments/osaan-dev/platform/rabbitmq/rabbitmq.yaml': 'spec:\n  image: rabbitmq:4.1.2-management\n',
  'environments/osaan-dev/operators/keycloak/kustomization.yaml':
    'resources:\n  - https://raw.githubusercontent.com/keycloak/keycloak-k8s-resources/26.0.1/kubernetes/kubernetes.yml # a trailing comment\n',
  'argocd/apps/valkey-app.yaml': '      values: |\n        image:\n          tag: "9.1.0"\n',
  'environments/osaan-dev/platform/mail-server/mailpit.yaml': '          image: axllent/mailpit:v1.34.1\n',
};

const SERVICES = {
  'osaan-db': { image: 'postgres:17.2-alpine' },
  rabbitmq: { image: 'rabbitmq:4.1.2-management' },
  keycloak: { image: 'quay.io/keycloak/keycloak:26.0.1' },
  'osaan-valkey': { image: 'valkey/valkey:9.1.0-alpine' },
  mailpit: { image: 'axllent/mailpit:v1.34.1' },
};

const problems = (services = {}, files = {}) =>
  findProblems({ ...SERVICES, ...services }, (file) => ({ ...FILES, ...files })[file]);

test('Compose images that match what k3d declares pass', () => {
  assert.deepEqual(problems(), []);
});

test('each component fails when its Compose tag differs from k3d', () => {
  const stale = {
    'osaan-db': 'postgres:18.0-alpine',
    rabbitmq: 'rabbitmq:4-management',
    keycloak: 'quay.io/keycloak/keycloak:26.4',
    'osaan-valkey': 'valkey/valkey:9.0.3-alpine',
    mailpit: 'axllent/mailpit',
  };
  for (const [name, image] of Object.entries(stale)) {
    const found = problems({ [name]: { image } });
    assert.equal(found.length, 1, name);
    assert.ok(found[0].startsWith(`${name}: image is ${image}, expected `), found[0]);
  }
});

test('a version bumped in k3d alone fails until Compose follows', () => {
  assert.match(
    problems({}, {
      'environments/osaan-dev/operators/keycloak/kustomization.yaml': 'resources:\n  - https://raw.githubusercontent.com/keycloak/keycloak-k8s-resources/26.1.0/kubernetes/kubernetes.yml\n',
    })[0],
    /^keycloak: .*expected quay\.io\/keycloak\/keycloak:26\.1\.0 .*operators\/keycloak\/kustomization\.yaml/,
  );
});

test('a service k3d does not run is rejected, so applications stay out of Compose', () => {
  assert.match(problems({ 'employee-service': { build: {} } })[0], /^employee-service: not shared infrastructure/);
});

test('a missing infrastructure service is reported', () => {
  assert.match(problems({ mailpit: undefined })[0], /^mailpit: missing from docker-compose\.yaml/);
});

test('a k3d file that stops declaring an exact version fails rather than passing', () => {
  const untagged = { 'environments/osaan-dev/platform/mail-server/mailpit.yaml': '          image: axllent/mailpit\n' };
  assert.match(problems({}, untagged)[0], /^mailpit: .*mailpit\.yaml declares no exact version/);
  const commented = { 'environments/osaan-dev/platform/rabbitmq/rabbitmq.yaml': '  # image: rabbitmq:4.1.2-management\n' };
  assert.match(problems({}, commented)[0], /^rabbitmq: .*declares no exact version/);
});

const LOOPBACK_PORT = { mode: 'ingress', host_ip: '127.0.0.1', target: 5432, published: '5432', protocol: 'tcp' };

test('a port published on loopback passes, one without a host address or on 0.0.0.0 is reported', () => {
  assert.deepEqual(problems({ 'osaan-db': { ...SERVICES['osaan-db'], ports: [LOOPBACK_PORT] } }), []);
  for (const host_ip of [undefined, '0.0.0.0', '::']) {
    const found = problems({ 'osaan-db': { ...SERVICES['osaan-db'], ports: [{ ...LOOPBACK_PORT, host_ip }] } });
    assert.equal(found.length, 1, String(host_ip));
    assert.match(found[0], /^osaan-db: port 5432:5432 is published on /);
  }
});

test('docker-compose.yaml publishes every port on 127.0.0.1 only', () => {
  const exposed = findProblems(composeServices(), () => '').filter((problem) => problem.includes(' is published on '));
  assert.deepEqual(exposed, []);
});
