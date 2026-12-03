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
