// ArgoCD refuses what the project does not allow, which shows only in the cluster.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYamlDocuments } from './lib/yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const filesUnder = (dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.ya?ml$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
const documents = (dir) => filesUnder(dir).flatMap(readYamlDocuments);

const projects = Object.fromEntries(documents('argocd/projects').filter((d) => d.kind === 'AppProject').map((d) => [d.metadata.name, d]));
const apps = documents('argocd/apps');
const root = readYamlDocuments(join(ROOT, 'argocd/app-of-apps.yaml'))[0];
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

// The manifests name the namespace of every namespaced resource, so one without is cluster-scoped.
test('each project allows the cluster-scoped kinds its manifests declare', () => {
  const checked = [];
  for (const resource of argocdApps) {
    const { project, source } = specOf(resource);
    if (!source.path?.startsWith('environments/')) continue;
    const allowed = projects[project].spec.clusterResourceWhitelist.map(({ group, kind }) => `${group}/${kind}`);
    // KSOPS generators run in ArgoCD and never reach the cluster.
    for (const { apiVersion, kind, metadata } of documents(source.path).filter((d) => d?.metadata && !d.apiVersion.startsWith('viaduct.ai/'))) {
      if (metadata.namespace) continue;
      const id = `${apiVersion.includes('/') ? apiVersion.split('/')[0] : ''}/${kind}`;
      assert.ok(allowed.includes(id), `${resource.metadata.name}: ${kind} ${metadata.name} names no namespace, and project ${project} does not allow ${id}`);
      checked.push(kind);
    }
  }
  assert.ok(checked.includes('ClusterIssuer'), 'no cluster-scoped manifest was found');
});
