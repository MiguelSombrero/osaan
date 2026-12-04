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

// Istio 1.31 stopped publishing to Google Cloud Storage (its upgrade notes); the
// charts of 1.31 and later are only on blob.istio.io.
test('no Istio chart comes from the retired Google Cloud Storage repository', () => {
  for (const app of istioApps) assert.doesNotMatch(app.spec.source.repoURL, /googleapis\.com/, app.metadata.name);
});

// Istio reads these CRDs; k3s does not ship them. Istio 1.32 is built against
// Gateway API 1.7 and its documentation installs that release.
test('the Gateway API CRDs are installed before Istio and the ingress Gateway', () => {
  const crds = applications.find((a) => a.metadata.name === 'gateway-api-crds');
  assert.ok(crds, 'an Application installs them');
  assert.match(crds.spec.source.targetRevision, /^v1\.[7-9]\.\d+$/);
  assert.equal(crds.spec.source.path, 'config/crd', 'the standard channel, not the experimental one');
  assert.ok(platform.spec.sourceRepos.includes(crds.spec.source.repoURL), 'the platform project allows its repository');
  assert.ok(crds.spec.syncPolicy.syncOptions.includes('ServerSideApply=true'), 'the CRDs are too large for client-side apply');
  // The release's standard channel also carries a ValidatingAdmissionPolicy and its binding.
  const allowed = platform.spec.clusterResourceWhitelist.map((r) => r.kind);
  for (const kind of ['CustomResourceDefinition', 'ValidatingAdmissionPolicy', 'ValidatingAdmissionPolicyBinding']) {
    assert.ok(allowed.includes(kind), `the platform project allows ${kind}`);
  }
  const wave = (a) => Number(a.metadata.annotations['argocd.argoproj.io/sync-wave']);
  assert.ok(wave(crds) < wave(applications.find((a) => a.metadata.name === 'istiod')));
});

test('Istio\'s DNS capture is off: keycloak.local resolves through the CoreDNS override', () => {
  const istiod = applications.find((a) => a.metadata.name === 'istiod');
  assert.doesNotMatch(istiod.spec.source.helm.values, /DNS_CAPTURE/);
});
