// Istio's charts (base, istiod, cni, ztunnel) are separate Applications that must
// run one release: a mismatch shows only as a broken mesh in the cluster. Each
// Application is also checked for its source repository by argocd-projects.test.mjs.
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

// The chart repositories are Istio's own, whichever host publishes them.
const isIstioChart = (app) => /istio/.test(app.spec.source.repoURL ?? '');
const istioApps = applications.filter(isIstioChart);

test('every Istio chart is pinned to one version', () => {
  const versions = new Map(istioApps.map((app) => [app.metadata.name, app.spec.source.targetRevision]));
  assert.ok(versions.size >= 2, 'the Istio charts are found: base and istiod at least');
  assert.equal(new Set(versions.values()).size, 1, `Istio charts differ: ${JSON.stringify([...versions])}`);
});
