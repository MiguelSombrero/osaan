// The Istio Applications (iteration 4 task 05): every Istio chart is pinned to
// one version, from one repository that the platform project may use, and the
// project may install everything the Gateway API CRDs' release contains.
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
  assert.ok(istioApps.length >= 2, 'base and istiod at least');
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

// Istio reads the Gateway API CRDs; k3s does not ship them. The release's standard
// channel also carries a ValidatingAdmissionPolicy and its binding, which the
// project refused until it was allowed them.
test('the platform project may install the Gateway API CRDs release from its repository', () => {
  const crds = applications.find((a) => a.metadata.name === 'gateway-api-crds');
  assert.ok(crds, 'an Application installs them');
  assert.ok(platform.spec.sourceRepos.includes(crds.spec.source.repoURL), 'the platform project allows its repository');
  const allowed = platform.spec.clusterResourceWhitelist.map((r) => r.kind);
  for (const kind of ['CustomResourceDefinition', 'ValidatingAdmissionPolicy', 'ValidatingAdmissionPolicyBinding']) {
    assert.ok(allowed.includes(kind), `the platform project allows ${kind}`);
  }
});
