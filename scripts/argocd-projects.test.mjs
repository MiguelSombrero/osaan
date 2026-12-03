// Two AppProjects replace `default`: osaan holds the seven Osaan apps and
// reaches only this repository and the osaan-dev namespace; platform holds the
// operators and add-ons, and the cluster-scoped kinds they install.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const REPOSITORY = 'https://github.com/MiguelSombrero/osaan.git';
const CLUSTER = 'https://kubernetes.default.svc';
const OSAAN_APPS = [
  'employee-service',
  'skill-catalog-service',
  'competence-profile-service',
  'competence-matching-service',
  'osaan-ui',
  'osaan-admin-ui',
  'osaan-admin-backend',
];

const filesUnder = (dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.ya?ml$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
const documents = (dir) => filesUnder(dir).flatMap(readYamlDocuments);

const projects = Object.fromEntries(documents('argocd/projects').filter((d) => d.kind === 'AppProject').map((d) => [d.metadata.name, d]));
const apps = documents('argocd/apps');
const root = readYamlDocuments(join(ROOT, 'argocd/app-of-apps.yaml'))[0];
// An ApplicationSet's template is an Application's spec.
const specOf = (resource) => (resource.kind === 'ApplicationSet' ? resource.spec.template.spec : resource.spec);
const argocdApps = [root, ...apps].filter((d) => d.kind === 'Application' || d.kind === 'ApplicationSet');

test('exactly the projects platform and osaan are declared', () => {
  assert.deepEqual(Object.keys(projects).sort(), ['osaan', 'platform']);
});

test('osaan reaches only this repository and the osaan-dev namespace, and no cluster-scoped kind', () => {
  const { sourceRepos, destinations, clusterResourceWhitelist } = projects.osaan.spec;
  assert.deepEqual(sourceRepos, [REPOSITORY]);
  assert.deepEqual(destinations, [{ server: CLUSTER, namespace: 'osaan-dev' }]);
  assert.deepEqual(clusterResourceWhitelist ?? [], []);
});

test('the two ApplicationSets generate the seven Osaan apps, all in the osaan project', () => {
  const sets = apps.filter((d) => d.kind === 'ApplicationSet');
  assert.equal(sets.length, 2);
  for (const set of sets) assert.equal(set.spec.template.spec.project, 'osaan', set.metadata.name);
  const generated = sets.flatMap((s) => s.spec.generators.flatMap((g) => g.list.elements.map((e) => e.service)));
  assert.deepEqual(generated.sort(), [...OSAAN_APPS].sort());
});

test('every other application, and the root one, is in the platform project', () => {
  const others = argocdApps.filter((d) => d.kind === 'Application');
  assert.ok(others.length >= 10, 'the platform applications are found');
  for (const app of others) assert.equal(app.spec.project, 'platform', app.metadata.name);
});

test('no application leaves its project: each source repository and destination is allowed', () => {
  for (const resource of argocdApps) {
    const { project, source, sources = [source], destination } = specOf(resource);
    const allowed = projects[project].spec;
    for (const { repoURL } of sources) assert.ok(allowed.sourceRepos.includes(repoURL), `${resource.metadata.name}: ${repoURL}`);
    const namespace = destination.namespace;
    assert.ok(
      allowed.destinations.some((d) => d.server === destination.server && d.namespace === namespace),
      `${resource.metadata.name}: ${namespace}`,
    );
  }
});

test('platform allows the cluster-scoped kinds that the environment manifests declare', () => {
  // The cluster-scoped kinds that Kubernetes and the operators here define.
  const clusterScoped = ['Namespace', 'ClusterIssuer', 'PriorityClass', 'ClusterRole', 'ClusterRoleBinding', 'CustomResourceDefinition'];
  const allowed = projects.platform.spec.clusterResourceWhitelist.map((r) => r.kind);
  const declared = ['platform', 'gateway', 'testkube'].flatMap((dir) => documents(`environments/osaan-dev/${dir}`));
  const needed = [...new Set(declared.map((d) => d.kind).filter((kind) => clusterScoped.includes(kind)))];
  assert.ok(needed.includes('ClusterIssuer') && needed.includes('PriorityClass'));
  for (const kind of needed) assert.ok(allowed.includes(kind), `platform must allow ${kind}`);
});

test('setup-cluster.sh applies the projects before the root application', () => {
  const script = readFileSync(join(ROOT, 'setup-cluster.sh'), 'utf8');
  const projectsAt = script.search(/^kubectl apply -f argocd\/projects\/?$/m);
  const rootAt = script.search(/^kubectl apply -f argocd\/app-of-apps\.yaml$/m);
  assert.ok(projectsAt >= 0 && rootAt > projectsAt);
});

test('the root application syncs argocd/ without applying itself', () => {
  assert.equal(root.spec.source.path, 'argocd');
  assert.equal(root.spec.source.directory.recurse, true);
  assert.equal(root.spec.source.directory.exclude, 'app-of-apps.yaml');
});
