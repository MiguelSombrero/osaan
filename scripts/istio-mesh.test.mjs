// A release mismatch between the Istio Applications shows only as a broken mesh.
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
