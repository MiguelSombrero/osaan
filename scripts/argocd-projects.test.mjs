// Every ArgoCD application stays inside its AppProject. ArgoCD refuses to sync
// an application whose source or destination, or a cluster-scoped kind it
// installs, the project does not allow: a mismatch shows only in the cluster.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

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

test('no application leaves its project: each source repository and destination is allowed', () => {
  for (const resource of argocdApps) {
    const { project, source, destination } = specOf(resource);
    const allowed = projects[project].spec;
    assert.ok(allowed.sourceRepos.includes(source.repoURL), `${resource.metadata.name}: ${source.repoURL}`);
    const namespace = destination.namespace;
    assert.ok(
      allowed.destinations.some((d) => d.server === destination.server && d.namespace === namespace),
      `${resource.metadata.name}: ${namespace}`,
    );
  }
});

test('platform allows the cluster-scoped kinds that the environment manifests declare', () => {
  // The cluster-scoped kinds that Kubernetes and the operators here define.
  const clusterScoped = ['Namespace', 'ClusterIssuer', 'Bundle', 'PriorityClass', 'ClusterRole', 'ClusterRoleBinding', 'CustomResourceDefinition'];
  const allowed = projects.platform.spec.clusterResourceWhitelist.map((r) => r.kind);
  const declared = ['platform', 'gateway', 'testkube'].flatMap((dir) => documents(`environments/osaan-dev/${dir}`));
  const needed = [...new Set(declared.map((d) => d.kind).filter((kind) => clusterScoped.includes(kind)))];
  assert.ok(needed.includes('ClusterIssuer') && needed.includes('PriorityClass'));
  for (const kind of needed) assert.ok(allowed.includes(kind), `platform must allow ${kind}`);
});
