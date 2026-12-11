// What staging runs is decided by release.yaml, which is read by an
// ApplicationSet: a wrong template shows only as a missing tag in the cluster.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APPS } from './apps.mjs';
import { applicationsIn } from './memory-budget.mjs';
import { RELEASE_FILE, parseRelease } from './release.mjs';
import { readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const NAMESPACE = 'osaan-staging';

const argocd = readdirSync(join(ROOT, 'argocd'), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.ya?ml$/.test(entry.name))
  .flatMap((entry) => readYamlDocuments(join(entry.parentPath, entry.name)));
const project = argocd.find((d) => d.kind === 'AppProject' && d.metadata.name === NAMESPACE);
const release = parseRelease(readFileSync(join(ROOT, RELEASE_FILE), 'utf8'));
const applications = applicationsIn(argocd.filter((d) => d.kind === 'ApplicationSet' && d.metadata.name.startsWith('osaan-staging')));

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

test('no staging Application renders for an app that is not in the registry', () => {
  assert.deepEqual(applications.map((a) => a.metadata.name).sort(), APPS.map((a) => `staging-${a.name}`).sort());
});
