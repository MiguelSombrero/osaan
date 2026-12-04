import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseYaml, readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MANIFESTS = join(ROOT, 'environments/osaan-dev/testkube');
const TESTKUBE_NAMESPACE = 'testkube';

const manifests = readdirSync(MANIFESTS)
  .filter((file) => file.endsWith('.yaml'))
  .flatMap((file) => readYamlDocuments(join(MANIFESTS, file)));
const triggers = manifests.filter((m) => m.kind === 'TestTrigger');
const workflows = manifests.filter((m) => m.kind === 'TestWorkflow');

// What Testkube 2.16 does with a v1 TestTrigger and a deployment event
// (pkg/triggers/internal_trigger.go and matcher.go at tag 2.16.0).
//  - resourceSelector.namespace becomes the trigger's exact namespace, which is
//    checked first.
//  - nameRegex, namespaceRegex or labelSelector build a second selector, and
//    that one takes the namespace only from namespaceRegex. Without it the
//    selector falls back to the trigger's own namespace, `testkube`: so a
//    `namespace` beside a `nameRegex` is checked, and then ignored.
function matches(trigger, event) {
  const selector = trigger.spec.resourceSelector ?? {};
  const { namespace, nameRegex, namespaceRegex, labelSelector } = selector;
  if (namespace && namespace !== event.namespace) return false;
  if (!nameRegex && !namespaceRegex && !labelSelector) {
    return namespace ? true : trigger.metadata.namespace === event.namespace;
  }
  const nameMatched = nameRegex ? new RegExp(nameRegex).test(event.name) : true;
  const namespaceMatched = namespaceRegex
    ? new RegExp(namespaceRegex).test(event.namespace)
    : trigger.metadata.namespace === event.namespace;
  return nameMatched && namespaceMatched;
}

const triggerNamed = (name) => {
  const trigger = triggers.find((t) => t.metadata.name === name);
  assert.ok(trigger, `${name} is declared in environments/osaan-dev/testkube`);
  return trigger;
};

const deployments = (app) => `${readYaml(join(ROOT, `environments/osaan-dev/values/${app}.yaml`)).name}-dep`;
const OSAAN_DEPLOYMENTS = [
  'competence-matching-service', 'competence-profile-service', 'employee-service',
  'osaan-admin-backend', 'osaan-admin-ui', 'osaan-ui', 'skill-catalog-service',
].map(deployments);

test('the model of Testkube 2.16 ignores a namespace that sits beside a nameRegex', () => {
  const trigger = { metadata: { namespace: TESTKUBE_NAMESPACE }, spec: { resourceSelector: { namespace: 'osaan-dev', nameRegex: '.*' } } };
  assert.equal(matches(trigger, { namespace: 'osaan-dev', name: 'osaan-ui-dep' }), false);
  const fixed = { metadata: { namespace: TESTKUBE_NAMESPACE }, spec: { resourceSelector: { namespaceRegex: '^osaan-dev$', nameRegex: '.*' } } };
  assert.equal(matches(fixed, { namespace: 'osaan-dev', name: 'osaan-ui-dep' }), true);
});

test('every TestTrigger runs an existing workflow when a deployment image changes', () => {
  assert.ok(triggers.length >= 5, 'the smoke, e2e and admin e2e triggers are declared');
  for (const { metadata, apiVersion, spec } of triggers) {
    assert.equal(apiVersion, 'tests.testkube.io/v1', metadata.name);
    assert.equal(spec.resource, 'deployment', metadata.name);
    assert.equal(spec.event, 'deployment-image-update', metadata.name);
    assert.equal(spec.action, 'run', metadata.name);
    assert.equal(spec.execution, 'testworkflow', metadata.name);
    assert.ok(!spec.disabled, `${metadata.name} is not committed disabled`);
    const workflow = workflows.find((w) => w.metadata.name === spec.testSelector.name);
    assert.ok(workflow, `${metadata.name} names the workflow ${spec.testSelector.name}`);
    assert.equal(spec.testSelector.namespace ?? TESTKUBE_NAMESPACE, workflow.metadata.namespace ?? TESTKUBE_NAMESPACE);
  }
});

test('every TestTrigger selects its namespace with an anchored namespaceRegex, the form 2.16 matches', () => {
  for (const { metadata, spec } of triggers) {
    const selector = spec.resourceSelector;
    assert.equal(selector.namespace, undefined, `${metadata.name}: 2.16 ignores resourceSelector.namespace beside a nameRegex`);
    assert.match(selector.namespaceRegex ?? '', /^\^[a-z0-9-]+\$$/, `${metadata.name}: namespaceRegex names one namespace, anchored`);
  }
});

test('every TestTrigger fires for each deployment of its namespace and for no other namespace', () => {
  const smoke = [
    ['smoke-trigger-osaan-dev', 'osaan-dev', OSAAN_DEPLOYMENTS],
    ['smoke-trigger-keycloak', 'keycloak', ['keycloak-operator']],
    ['smoke-trigger-istio-system', 'istio-system', ['istiod', 'istio-ingressgateway']],
    ['osaan-dev-deployment-trigger', 'osaan-dev', OSAAN_DEPLOYMENTS],
  ];
  const namespaces = ['osaan-dev', 'keycloak', 'istio-system', TESTKUBE_NAMESPACE, 'argocd', 'osaan-dev-2'];
  for (const [name, own, names] of smoke) {
    const trigger = triggerNamed(name);
    for (const deployment of names) {
      assert.equal(matches(trigger, { namespace: own, name: deployment }), true, `${name} fires for ${own}/${deployment}`);
    }
    for (const namespace of namespaces.filter((n) => n !== own)) {
      assert.equal(matches(trigger, { namespace, name: names[0] }), false, `${name} stays quiet in ${namespace}`);
    }
  }
});

test('the image update of an osaan-dev deployment runs the smoke, UI e2e and, for the admin UI, its e2e workflow', () => {
  const runs = (event) => triggers.filter((t) => matches(t, event)).map((t) => t.spec.testSelector.name).sort();
  assert.deepEqual(runs({ namespace: 'osaan-dev', name: deployments('osaan-ui') }), ['cluster-smoke', 'osaan-ui-e2e']);
  assert.deepEqual(runs({ namespace: 'osaan-dev', name: deployments('osaan-admin-ui') }), [
    'cluster-smoke', 'osaan-admin-ui-e2e', 'osaan-ui-e2e',
  ]);
  assert.deepEqual(runs({ namespace: 'keycloak', name: 'keycloak-operator' }), ['cluster-smoke']);
  assert.deepEqual(runs({ namespace: TESTKUBE_NAMESPACE, name: 'testkube-api-server' }), []);
});

test('the Testkube API watches every namespace a trigger selects', () => {
  const testkube = readYamlDocuments(join(ROOT, 'argocd/apps/testkube-app.yaml')).find((m) => m.metadata.name === 'testkube');
  assert.ok(testkube, 'argocd/apps/testkube-app.yaml declares the testkube Application');
  const api = parseYaml(testkube.spec.source.helm.values)['testkube-api'];
  assert.equal(api.multinamespace.enabled, true);
  for (const { metadata, spec } of triggers) {
    const namespace = spec.resourceSelector.namespaceRegex.replace(/^\^|\$$/g, '');
    assert.ok(api.additionalNamespaces.includes(namespace), `${metadata.name} selects ${namespace}, which the API does not watch`);
  }
});

test('Testkube runs 2.16 with the chart\'s own object store image and no other storage override', () => {
  const testkube = readYamlDocuments(join(ROOT, 'argocd/apps/testkube-app.yaml')).find((m) => m.metadata.name === 'testkube');
  assert.match(testkube.spec.source.targetRevision, /^2\.16\.\d+$/);
  const api = parseYaml(testkube.spec.source.helm.values)['testkube-api'];
  // Artifacts, the Playwright reports among them, upload through the API to an S3-compatible store.
  assert.equal(api.minio.enabled, true);
  assert.equal(api.minio.image, undefined, 'the chart pairs its MinIO image with each release; pgsty/minio is gone');
  assert.equal(api.logs.storage, 'minio');
});

test('MongoDB is replaced, not rolled: its one volume holds one mongod\'s lock', () => {
  const testkube = readYamlDocuments(join(ROOT, 'argocd/apps/testkube-app.yaml')).find((m) => m.metadata.name === 'testkube');
  assert.equal(parseYaml(testkube.spec.source.helm.values).mongodb.updateStrategy.type, 'Recreate');
});
