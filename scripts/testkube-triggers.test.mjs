import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DEPLOYED_APP_NAMES as APP_NAMES, DEPLOYED_APPS as APPS } from './apps.mjs';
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

// The workflows a trigger runs: testSelector.name or the names its nameRegex matches.
const selectedWorkflows = (trigger) => {
  const { name, nameRegex } = trigger.spec.testSelector;
  return workflows.map((w) => w.metadata.name).filter((n) => (name ? n === name : new RegExp(nameRegex).test(n)));
};

const triggerNamed = (name) => {
  const trigger = triggers.find((t) => t.metadata.name === name);
  assert.ok(trigger, `${name} is declared in environments/osaan-dev/testkube`);
  return trigger;
};

const deployments = (app) => `${readYaml(join(ROOT, `environments/osaan-dev/values/${app}.yaml`)).name}-dep`;
const OSAAN_DEPLOYMENTS = APP_NAMES.map(deployments);

test('the model of Testkube 2.16 ignores a namespace that sits beside a nameRegex', () => {
  const trigger = { metadata: { namespace: TESTKUBE_NAMESPACE }, spec: { resourceSelector: { namespace: 'osaan-dev', nameRegex: '.*' } } };
  assert.equal(matches(trigger, { namespace: 'osaan-dev', name: 'osaan-ui-dep' }), false);
  const fixed = { metadata: { namespace: TESTKUBE_NAMESPACE }, spec: { resourceSelector: { namespaceRegex: '^osaan-dev$', nameRegex: '.*' } } };
  assert.equal(matches(fixed, { namespace: 'osaan-dev', name: 'osaan-ui-dep' }), true);
});

test('every TestTrigger runs an existing workflow when a deployment rolls out', () => {
  assert.ok(triggers.length >= 3, 'the osaan-dev, keycloak and istio-system triggers are declared');
  for (const { metadata, apiVersion, spec } of triggers) {
    assert.equal(apiVersion, 'tests.testkube.io/v1', metadata.name);
    assert.equal(spec.resource, 'deployment', metadata.name);
    // Helm values change dev's Deployments without a new image; the others roll out for an image only.
    const event = metadata.name === 'osaan-dev-deployment-trigger' ? 'deployment-generation-modified' : 'deployment-image-update';
    assert.equal(spec.event, event, metadata.name);
    assert.equal(spec.action, 'run', metadata.name);
    assert.equal(spec.execution, 'testworkflow', metadata.name);
    assert.ok(!spec.disabled, `${metadata.name} is not committed disabled`);
    assert.ok(selectedWorkflows({ spec }).length > 0, `${metadata.name} selects an existing workflow`);
    assert.equal(spec.testSelector.namespace ?? TESTKUBE_NAMESPACE, TESTKUBE_NAMESPACE, metadata.name);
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
    ['smoke-trigger-keycloak', 'keycloak', ['keycloak-operator']],
    ['smoke-trigger-istio-system', 'istio-system', ['istiod', 'istio-ingressgateway']],
    ['osaan-dev-deployment-trigger', 'osaan-dev', OSAAN_DEPLOYMENTS],
    ['osaan-staging-deployment-trigger', 'osaan-staging', OSAAN_DEPLOYMENTS],
  ];
  const namespaces = ['osaan-dev', 'osaan-staging', 'keycloak', 'istio-system', TESTKUBE_NAMESPACE, 'argocd', 'osaan-dev-2'];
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

test("the image update of an app's deployment runs every workflow the registry names for the app", () => {
  const runs = (event) => new Set(triggers.filter((t) => matches(t, event)).flatMap(selectedWorkflows));
  for (const app of APPS) {
    const run = runs({ namespace: 'osaan-dev', name: deployments(app.name) });
    for (const workflow of app.workflows) assert.ok(run.has(workflow), `${app.name} runs ${workflow}`);
  }
  assert.deepEqual([...runs({ namespace: 'keycloak', name: 'keycloak-operator' })], ['cluster-smoke']);
  // Staging is tested by its own smoke workflow, which dev's updates never run.
  for (const app of APPS) assert.deepEqual([...runs({ namespace: 'osaan-staging', name: deployments(app.name) })], ['staging-smoke'], app.name);
  assert.deepEqual([...runs({ namespace: TESTKUBE_NAMESPACE, name: 'testkube-api-server' })], []);
});

// Testkube 2.16 as read at tag 2.16.0 (pkg/triggers/matcher.go, executor.go, scraper.go) and seen
// in its logs: one goroutine handles the events one after another, and for each trigger an event
// matches it sleeps the trigger's delay and then schedules the executions, unless the policy is
// `forbid` and an execution of that trigger is still queued or running (skipped, no sleep) or
// `replace` (the running ones are aborted, and the new execution is made all the same).
const RUN_SECONDS = { 'cluster-smoke': 8, 'staging-smoke': 8, 'osaan-ui-e2e': 75, 'osaan-admin-ui-e2e': 12 };
const ROLLOUT_SECONDS = 20; // the slowest of seven osaan-dev deployments changed at once, in task 10
// How far apart the updates of one merge reach Testkube. In osaan-dev ArgoCD polls for each app on
// its own (timeout.reconciliation 120 s plus up to 60 s of jitter; an ApplicationSet every 3 minutes).
const ARRIVAL_SECONDS = { 'osaan-dev': 180, 'osaan-staging': 2 };

function burst(order, namespace, declared = triggers) {
  const events = OSAAN_DEPLOYMENTS.map((name, i) => ({ namespace, name, at: (i * ARRIVAL_SECONDS[namespace]) / (OSAAN_DEPLOYMENTS.length - 1) }));
  const active = new Map();
  const runs = [];
  let clock = 0;
  for (const event of events) {
    clock = Math.max(clock, event.at);
    for (const trigger of order(declared.filter((t) => matches(t, event)))) {
      const own = active.get(trigger.metadata.name) ?? [];
      const live = own.filter((run) => run.end > clock);
      if (trigger.spec.concurrencyPolicy === 'forbid' && live.length > 0) continue;
      for (const run of live) run.end = clock;
      clock += parseInt(trigger.spec.delay ?? '0', 10);
      const started = selectedWorkflows(trigger).map((workflow) => ({ workflow, start: clock, end: clock + RUN_SECONDS[workflow] }));
      active.set(trigger.metadata.name, started);
      runs.push(...started);
    }
  }
  return runs;
}

test('osaan-dev deployments updated by one merge run each workflow once, after the last has rolled out', () => {
  // Testkube walks a burst's triggers in no fixed order.
  for (const order of [(list) => list, (list) => [...list].reverse()]) {
    const runs = burst(order, 'osaan-dev');
    assert.deepEqual([...new Set(runs.map((run) => run.workflow))].sort(), ['cluster-smoke', 'osaan-admin-ui-e2e', 'osaan-ui-e2e']);
    for (const workflow of new Set(runs.map((run) => run.workflow))) {
      const own = runs.filter((run) => run.workflow === workflow);
      assert.equal(own.length, 1, `${workflow} runs ${own.length} times`);
      assert.ok(own[0].start >= ARRIVAL_SECONDS['osaan-dev'] + ROLLOUT_SECONDS, `${workflow} starts at ${own[0].start}s, before the rollout is over`);
    }
  }
});

// A promotion or a rollback gives every osaan-staging Deployment a new image within seconds.
test('seven osaan-staging deployments updated at once run the smoke workflow once, after the last has rolled out', () => {
  for (const order of [(list) => list, (list) => [...list].reverse()]) {
    const runs = burst(order, 'osaan-staging');
    assert.equal(runs.length, 1, `${runs.length} runs`);
    assert.equal(runs[0].workflow, 'staging-smoke');
    assert.ok(runs[0].start >= ARRIVAL_SECONDS['osaan-staging'] + ROLLOUT_SECONDS, `starts at ${runs[0].start}s, before the rollout is over`);
  }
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

test('Testkube runs 2.16, the release whose matching the model above follows', () => {
  // A new minor may match differently: read its matcher again and update the model with the version.
  const testkube = readYamlDocuments(join(ROOT, 'argocd/apps/testkube-app.yaml')).find((m) => m.metadata.name === 'testkube');
  assert.match(testkube.spec.source.targetRevision, /^2\.16\.\d+$/);
});
