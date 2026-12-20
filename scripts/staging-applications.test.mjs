// What staging runs is decided by release.yaml, which is read by an
// ApplicationSet: a wrong template shows only as a missing tag in the cluster.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DEPLOYED_APPS as APPS } from './apps.mjs';
import { applicationsIn, plannedRelease, renderSource } from './memory-budget.mjs';
import { parseYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const NAMESPACE = 'osaan-staging';

const argocd = readdirSync(join(ROOT, 'argocd'), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.ya?ml$/.test(entry.name))
  .flatMap((entry) => readYamlDocuments(join(entry.parentPath, entry.name)));
const project = argocd.find((d) => d.kind === 'AppProject' && d.metadata.name === NAMESPACE);
// release.yaml does not exist before the first promotion: the test then renders a planned release.
const release = plannedRelease();
const applications = applicationsIn(argocd.filter((d) => d.kind === 'ApplicationSet' && d.metadata.name === 'osaan-staging-apps'));

test('a project allows osaan-staging and no other namespace', () => {
  assert.ok(project, 'argocd/projects declares the AppProject osaan-staging');
  assert.deepEqual(project.spec.destinations.map((d) => d.namespace), [NAMESPACE]);
  assert.deepEqual(project.spec.clusterResourceWhitelist ?? [], []);
});

for (const app of APPS) {
  test(`${app.name} renders a staging Application of the release's version and digest`, () => {
    const found = applications.filter((a) => a.metadata.name === `staging-${app.name}`);
    assert.equal(found.length, 1, `one Application staging-${app.name}`);
    const { spec } = found[0];
    assert.equal(spec.project, NAMESPACE);
    assert.equal(spec.destination.namespace, NAMESPACE);
    // The chart and the values come from the tag, so a rollback restores them too.
    assert.equal(spec.source.targetRevision, release.version);
    const tag = spec.source.helm.parameters.find((p) => p.name === 'image.tag');
    assert.equal(tag.value, `${release.version}@${release.digests[app.name]}`);
    assert.equal(tag.forceString, true);
    const files = spec.source.helm.valueFiles;
    assert.deepEqual(files, [
      `/environments/osaan-dev/app-defaults/${app.defaults}.yaml`,
      `/environments/osaan-dev/values/${app.name}.yaml`,
      `/environments/osaan-staging/values/${app.name}.yaml`,
    ]);
  });
}

// A branch of the repository stands in for dev, a release's tag for the version.
test("staging's apps and their defaults come from apps.json at the release's tag, not dev's", () => {
  const [first, second] = APPS;
  const released = [first, { ...second, defaults: 'as-released' }];
  const released1 = { version: 'v2026.12.2', digests: Object.fromEntries(released.map((a) => [a.name, `sha256:${'1'.repeat(64)}`])) };
  const onDev = [{ ...second, defaults: 'as-on-dev' }, { ...first, name: 'added-on-dev' }];
  const read = (revision, path) => {
    if (path === 'apps.json') return revision === released1.version ? released : onDev;
    assert.deepEqual([revision, path], ['dev', 'environments/osaan-staging/release.yaml']);
    return released1;
  };
  const appsets = argocd.filter((d) => d.kind === 'ApplicationSet' && d.metadata.name === 'osaan-staging-apps');
  const rendered = applicationsIn(appsets, { read });
  assert.deepEqual(rendered.map((a) => a.metadata.name), released.map((a) => `staging-${a.name}`));
  assert.equal(rendered[1].spec.source.helm.valueFiles[0], '/environments/osaan-dev/app-defaults/as-released.yaml');
});

test('no staging Application renders for an app that is not in the registry', () => {
  assert.deepEqual(applications.map((a) => a.metadata.name).sort(), APPS.map((a) => `staging-${a.name}`).sort());
});

// Dev's values at the tag leave names that mean osaan-dev, and a realm name, wherever the overlay misses one.
test('nothing a staging app renders points at osaan-dev or at the osaan realm', () => {
  for (const { metadata, spec } of applications) {
    const rendered = renderSource(spec.source, { namespace: NAMESPACE, name: metadata.name }).filter((d) => d.kind === 'ConfigMap' || d.kind === 'Deployment');
    assert.ok(rendered.length >= 2, metadata.name);
    const text = JSON.stringify(rendered);
    assert.doesNotMatch(text, /osaan-dev/, metadata.name);
    assert.doesNotMatch(text, /\/realms\/osaan(?!-staging)/, metadata.name);
  }
});

test('the namespace is in the ambient mesh and enforces restricted Pod Security, as osaan-dev is', () => {
  const [staging] = readYamlDocuments(join(ROOT, 'environments/osaan-staging/namespace/namespace.yaml'));
  const dev = readYamlDocuments(join(ROOT, 'environments/osaan-dev/bootstrap/namespaces.yaml')).find((d) => d.metadata.name === 'osaan-dev');
  assert.equal(staging.metadata.name, NAMESPACE);
  assert.deepEqual(staging.metadata.labels, { ...dev.metadata.labels, name: NAMESPACE });
  // The namespace goes in before anything that is created in it.
  const wave = (name) => Number(argocd.find((d) => d.kind === 'Application' && d.metadata.name === name).metadata.annotations['argocd.argoproj.io/sync-wave']);
  assert.ok(wave('staging-namespace') < wave('staging-secrets') && wave('staging-secrets') < wave('staging-platform'));
});

test("staging's apps find the waypoint their Services name, in their own namespace", () => {
  const waypoint = readYamlDocuments(join(ROOT, 'environments/osaan-staging/platform/istio/waypoint.yaml')).find((d) => d.kind === 'Gateway');
  assert.equal(waypoint.metadata.namespace, NAMESPACE);
  assert.equal(waypoint.spec.gatewayClassName, 'istio-waypoint');
  for (const { metadata, spec } of applications) {
    const service = renderSource(spec.source, { namespace: NAMESPACE, name: metadata.name }).find((d) => d.kind === 'Service');
    assert.equal(service.metadata.labels['istio.io/use-waypoint'], waypoint.metadata.name, metadata.name);
  }
});

// A route whose Service is missing is Degraded, so staging-platform, which runs before
// any release exists, must route only to what it deploys itself.
test("staging's platform routes to no Service that an app creates", () => {
  const appServices = new Set(applications.flatMap(({ metadata, spec }) => renderSource(spec.source, { namespace: NAMESPACE, name: metadata.name }).filter((d) => d.kind === 'Service').map((d) => d.metadata.name)));
  const routes = readdirSync(join(ROOT, 'environments/osaan-staging/platform/routes')).flatMap((f) => readYamlDocuments(join(ROOT, 'environments/osaan-staging/platform/routes', f)));
  const backends = routes.flatMap((r) => r.spec.rules.flatMap((rule) => rule.backendRefs.map((b) => b.name)));
  assert.ok(backends.length > 0);
  assert.deepEqual(backends.filter((name) => appServices.has(name)), []);
});

// Both Valkeys are the same chart and ACL: an app's password is checked against it.
test("staging's Valkey has the values of dev's, in its own namespace", () => {
  const valkey = (name) => argocd.find((d) => d.kind === 'Application' && d.metadata.name === name);
  const [dev, staging] = ['valkey', 'staging-valkey'].map(valkey);
  assert.deepEqual(parseYaml(staging.spec.source.helm.values), parseYaml(dev.spec.source.helm.values));
  assert.equal(staging.spec.source.targetRevision, dev.spec.source.targetRevision);
  assert.equal(staging.spec.destination.namespace, NAMESPACE);
});

// A Keycloak user's id is unique across the realms of one Keycloak, so the ids that
// employee-service's seed migration names (keycloak_id) belong to dev's realm. An
// employee's email is unique too, so staging's users have emails of their own and
// employee-service adds an employee for each at their first sign-in.
test("the realm's seed users are dev's, without their ids or emails", () => {
  const key = (user) => [user.username, user.firstName, user.lastName, [...user.realmRoles].sort().join()];
  const dev = readYamlDocuments(join(ROOT, 'environments/osaan-dev/keycloak-realm/osaan-realm.yaml'))[0].users;
  const staging = JSON.parse(readFileSync(join(ROOT, 'environments/osaan-staging/keycloak-realm/seed-users.json'), 'utf8'));
  assert.equal(staging.ifResourceExists, 'SKIP', 'users apply once and are kept');
  assert.deepEqual(staging.users.map(key), dev.map(key));
  const seeded = readFileSync(join(ROOT, 'microservices/employee-service/src/main/resources/db/migration/V2__seed_employees.sql'), 'utf8');
  for (const user of staging.users) {
    assert.equal(user.id, undefined, `${user.username} has no id of dev's realm`);
    assert.ok(!seeded.includes(user.email), `${user.email} is not an employee of the seed migration`);
  }
});

test("the Valkey the apps are told to reach is the Service staging's Valkey makes", () => {
  const { metadata, spec } = argocd.find((d) => d.kind === 'Application' && d.metadata.name === 'staging-valkey');
  const service = renderSource(spec.source, { namespace: NAMESPACE, name: metadata.name }).find((d) => d.kind === 'Service');
  const hosts = ['osaan-ui', 'osaan-admin-backend', 'skill-catalog-service'].map((app) => {
    const { data } = renderSource(applications.find((a) => a.metadata.name === `staging-${app}`).spec.source, { namespace: NAMESPACE, name: app }).find((d) => d.kind === 'ConfigMap');
    return data.REDIS_HOST ?? data.SPRING_DATA_REDIS_HOST;
  });
  assert.deepEqual(hosts, Array(3).fill(`${service.metadata.name}.${NAMESPACE}.svc.cluster.local`));
});
