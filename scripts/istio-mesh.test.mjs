// The Istio Applications (iteration 4 task 05): every Istio chart is pinned to
// one version, from a repository that the platform project may use. Later
// steps of the task add what the mesh is made of: Gateway API routes, ambient
// mode and the workload certificate lifetime.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const APPS_DIR = join(ROOT, 'argocd/apps');

const applications = readdirSync(APPS_DIR)
  .filter((f) => /\.ya?ml$/.test(f))
  .flatMap((f) => readYamlDocuments(join(APPS_DIR, f)))
  .filter((d) => d.kind === 'Application');
const platform = readYamlDocuments(join(ROOT, 'argocd/projects/platform.yaml'))[0];

// The chart repositories are Istio's own, whichever host publishes them.
const isIstioChart = (app) => /istio/.test(app.spec.source.repoURL ?? '');
const istioApps = applications.filter(isIstioChart);

test('the Istio charts are found', () => {
  assert.ok(istioApps.length >= 3, 'base, istiod and the ingress gateway at least');
});

test('every Istio chart is pinned to one version', () => {
  const versions = new Map(istioApps.map((app) => [app.metadata.name, app.spec.source.targetRevision]));
  assert.equal(new Set(versions.values()).size, 1, `Istio charts differ: ${JSON.stringify([...versions])}`);
  for (const version of versions.values()) assert.match(version, /^1\.\d+\.\d+$/);
});

test('every Istio chart comes from one repository that the platform project allows', () => {
  const repos = new Set(istioApps.map((app) => app.spec.source.repoURL));
  assert.equal(repos.size, 1, `Istio charts come from ${[...repos]}`);
  for (const repo of repos) assert.ok(platform.spec.sourceRepos.includes(repo), `${repo} is a source repository of the platform project`);
});

// Istio 1.31 stopped publishing to Google Cloud Storage (its upgrade notes); the
// charts of 1.31 and later are only on blob.istio.io.
test('no Istio chart comes from the retired Google Cloud Storage repository', () => {
  for (const app of istioApps) assert.doesNotMatch(app.spec.source.repoURL, /googleapis\.com/, app.metadata.name);
});
