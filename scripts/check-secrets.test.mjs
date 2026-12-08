import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findProblems } from './check-secrets.mjs';

const ENCRYPTED_FIELD = 'ENC[AES256_GCM,data:abc=,iv:def=,tag:ghi=,type:str]';
const sopsBlock = `sops:
    age:
        - recipient: age1example
    mac: ENC[AES256_GCM,data:mac=,iv:iv=,tag:tag=,type:str]
    version: 3.10.2
`;
const secret = (body, { name = 'demo', namespace = 'osaan-dev' } = {}) => `apiVersion: v1
kind: Secret
metadata:
  name: ${name}
  namespace: ${namespace}
type: Opaque
${body}`;
const plain = secret('stringData:\n  password: hunter2\n');
const encrypted = secret(`stringData:\n  password: ${ENCRYPTED_FIELD}\n${sopsBlock}`);

const GENERATOR = `apiVersion: viaduct.ai/v1
kind: ksops
metadata:
  name: osaan-dev-secrets
  annotations:
    config.kubernetes.io/function: |
      exec:
        path: ksops
files:
  - ./demo.enc.yaml
`;

const GOOD = {
  'environments/osaan-dev/secrets/demo.enc.yaml': encrypted,
  'environments/osaan-dev/secrets/ksops-generator.yaml': GENERATOR,
  'environments/osaan-dev/secrets/secrets-template.yaml.example': plain,
  'environments/osaan-dev/values/osaan-ui.yaml': 'name: osaan-ui\n',
};
const problems = (files) => findProblems(Object.keys(files), (f) => files[f]);

test('encrypted secrets, a generator that lists them and the template have no problems', () => {
  assert.deepEqual(problems(GOOD), []);
});

test('a Secret with data committed unencrypted is a problem, in data and in stringData', () => {
  for (const body of ['stringData:\n  password: hunter2\n', 'data:\n  password: aHVudGVyMg==\n']) {
    const found = problems({ ...GOOD, 'environments/osaan-dev/platform/leak.yaml': secret(body) });
    assert.equal(found.length, 1, body);
    assert.match(found[0], /^environments\/osaan-dev\/platform\/leak\.yaml: Secret demo has data that is not SOPS-encrypted/);
  }
});

test('the template is the one unencrypted Secret allowed', () => {
  assert.deepEqual(problems({ ...GOOD, 'somewhere/else/secrets-template.yaml.example': plain }), []);
  assert.equal(problems({ ...GOOD, 'somewhere/else/other.yaml.example': plain }).length, 1);
});

test('a Secret among other documents in a file is found', () => {
  const file = `apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: x\n---\n${plain}`;
  assert.equal(problems({ ...GOOD, 'environments/osaan-dev/platform/mixed.yaml': file }).length, 1);
});

test('a Secret with a sops block but one value left in plain text is a problem', () => {
  const partly = secret(`stringData:\n  encrypted: ${ENCRYPTED_FIELD}\n  forgotten: hunter2\n${sopsBlock}`);
  const found = problems({ ...GOOD, 'environments/osaan-dev/secrets/demo.enc.yaml': partly });
  assert.equal(found.length, 1);
  assert.match(found[0], /key forgotten/);
});

test('a Secret without data is not a problem', () => {
  for (const body of ['', 'stringData: {}\n', 'data:\n']) {
    assert.deepEqual(problems({ ...GOOD, 'environments/osaan-dev/platform/empty.yaml': secret(body) }), [], body);
  }
});

test('a chart template that renders a Secret with data is a problem too', () => {
  const template = secret('stringData:\n  password: {{ .Values.password | quote }}\n');
  assert.equal(problems({ ...GOOD, 'charts/osaan-ui/templates/secret.yaml': template }).length, 1);
});

test('an encrypted secret file that no generator lists never reaches the cluster', () => {
  const found = problems({ ...GOOD, 'environments/osaan-dev/secrets/forgotten.enc.yaml': encrypted });
  assert.equal(found.length, 1);
  assert.match(found[0], /forgotten\.enc\.yaml: no ksops generator lists it/);
});

test('a generator that lists a file that does not exist is a problem', () => {
  const generator = GENERATOR + '  - ./missing.enc.yaml\n';
  const found = problems({ ...GOOD, 'environments/osaan-dev/secrets/ksops-generator.yaml': generator });
  assert.equal(found.length, 1);
  assert.match(found[0], /ksops-generator\.yaml: lists \.\/missing\.enc\.yaml, which does not exist/);
});

const realm = (secretLine) => `realm: osaan
clients:
  - clientId: osaan-ui
    ${secretLine}
    publicClient: false
users:
  - username: anna
    credentials:
      - type: password
        value: anna
        temporary: false
`;
const REALM_FILE = 'environments/osaan-dev/keycloak-realm/osaan-realm.yaml';

test('a client secret in the realm file is a problem unless it names an environment variable', () => {
  assert.deepEqual(problems({ ...GOOD, [REALM_FILE]: realm('secret: $(env:OSAAN_UI_CLIENT_SECRET)') }), []);
  assert.deepEqual(problems({ ...GOOD, [REALM_FILE]: realm('secret: "$(env:OSAAN_UI_CLIENT_SECRET)"') }), []);
  for (const line of ['secret: osaan-secret', 'secret: "osaan-secret"', '"secret": "osaan-secret"']) {
    const found = problems({ ...GOOD, [REALM_FILE]: realm(line) });
    assert.equal(found.length, 1, line);
    assert.match(found[0], /osaan-realm\.yaml: client osaan-ui has its secret in plain text/);
  }
});

test('the seeded users\' passwords in the realm are not client secrets', () => {
  assert.deepEqual(problems({ ...GOOD, [REALM_FILE]: realm('enabled: true') }), []);
});

test('an admin password given as a literal value in a Keycloak manifest is a problem, one read from a Secret is not', () => {
  const env = (rest) => `kind: Job\nspec:\n  containers:\n    - name: sync\n      env:\n        - name: KEYCLOAK_PASSWORD\n${rest}`;
  const fromSecret = env('          valueFrom:\n            secretKeyRef:\n              name: keycloak-admin\n              key: password\n');
  assert.deepEqual(problems({ ...GOOD, 'environments/osaan-dev/keycloak-realm/sync-job.yaml': fromSecret }), []);
  for (const name of ['KEYCLOAK_PASSWORD', 'KC_BOOTSTRAP_ADMIN_PASSWORD', 'BOOTSTRAP_PASSWORD']) {
    const literal = env('          value: hunter2\n').replace('KEYCLOAK_PASSWORD', name);
    const found = problems({ ...GOOD, 'environments/osaan-dev/platform/keycloak/keycloak.yaml': literal });
    assert.equal(found.length, 1, name);
    assert.match(found[0], new RegExp(`keycloak\\.yaml: ${name} has a literal value`));
  }
});

// YAML that reads the same to Kubernetes as the block style above, and so must
// to the check.
test('an unencrypted Secret is found however its YAML is written', () => {
  const written = {
    'flow style': '{apiVersion: v1, kind: Secret, metadata: {name: demo}, stringData: {password: hunter2}}\n',
    'flow-style data': secret('stringData: {password: hunter2}\n'),
    'quoted keys': '"apiVersion": v1\n"kind": Secret\n"metadata":\n  name: demo\n"stringData":\n  password: hunter2\n',
    'data after a block scalar': secret('immutable: false\nstringData:\n  note: |\n    ENC[not a value of its own]\n  password: hunter2\n'),
  };
  for (const [how, text] of Object.entries(written)) {
    const found = problems({ ...GOOD, 'environments/osaan-dev/platform/leak.yaml': text });
    assert.ok(found.some((problem) => /leak\.yaml: Secret demo has data that is not SOPS-encrypted/.test(problem)), how);
  }
});

test('a YAML file the check cannot read is a problem, not a pass', () => {
  const found = problems({ ...GOOD, 'environments/osaan-dev/platform/broken.yaml': 'kind: Secret\n  stringData: [\n' });
  assert.equal(found.length, 1);
  assert.match(found[0], /^environments\/osaan-dev\/platform\/broken\.yaml: cannot be read as YAML/);
});
