// A mismatch shows only after merge: an image built and never deployed, or
// deployed and never verified.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APP_NAMES, APPS, DEPLOYED_APP_NAMES, DEPLOYED_APPS } from './apps.mjs';
import { appsToBuild, buildMatrix } from './changed-apps.mjs';
import { selectApps } from './cluster-verify.mjs';
import { parseYaml } from './lib/yaml.mjs';
import { APP_NAMES as RENDERED, effectiveValues } from './render-chart.mjs';
import { selectComponents } from './verify.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const sorted = (list) => [...list].sort();
const environments = readdirSync(`${ROOT}environments`);

test('the ApplicationSets render one Application for every deployed app of the registry, and no other', () => {
  assert.deepEqual(sorted(RENDERED), sorted(DEPLOYED_APP_NAMES));
  assert.equal(new Set(APP_NAMES).size, APP_NAMES.length, 'no app is listed twice');
});

test("build.yml builds the registry's apps, from the matrix the script writes", () => {
  const matrix = buildMatrix(appsToBuild({ sha: 'unused', all: true }));
  assert.deepEqual(matrix.map((entry) => entry.app), APP_NAMES);
  const workflow = (name) => parseYaml(readFileSync(`${ROOT}.github/workflows/${name}`, 'utf8'));
  const job = workflow('build.yml').jobs['build-and-push'];
  assert.equal(job.strategy.matrix.image, '${{ fromJson(needs.detect-changes.outputs.matrix) }}');
  // GitHub passes an input the matrix lacks as an empty string. YAML 1.1 reads the key `on` as true.
  const inputs = Object.keys(workflow('build-image.yml').true.workflow_call.inputs);
  assert.deepEqual(sorted(Object.keys(matrix[0])), sorted(inputs));
  assert.deepEqual(job.with, Object.fromEntries(inputs.map((input) => [input, `\${{ matrix.image.${input} }}`])));
});

test("cluster-verify selects the registry's deployed apps, all of them when the registry changes", () => {
  for (const file of ['charts/osaan-app/Chart.yaml', 'apps.json']) assert.deepEqual(selectApps([file]).apps, DEPLOYED_APP_NAMES, file);
});

test('a change confined to a build-only service selects verification without a cluster deployment', () => {
  for (const app of APPS.filter((app) => Object.hasOwn(app, 'buildOnly'))) {
    assert.deepEqual(selectApps([`${app.source}/changed`]), { apps: [], tests: false });
    assert.ok(selectComponents([`${app.source}/changed`]).includes(app.name));
  }
});

for (const app of APPS) {
  test(`${app.name} has its source, Dockerfile and checks in make verify`, () => {
    assert.ok(existsSync(`${ROOT}${app.source}`), app.source);
    assert.ok(existsSync(`${ROOT}${app.dockerfile}`), app.dockerfile);
    assert.notDeepEqual(selectComponents([`${app.source}/changed`]), ['scripts'], `a change in ${app.source} is verified`);
  });
}

for (const app of DEPLOYED_APPS) {
  test(`${app.name} has values in every environment that point to its built image`, () => {
    // Staging reads dev's defaults and values, and lists its own file last.
    assert.ok(existsSync(`${ROOT}environments/osaan-dev/app-defaults/${app.defaults}.yaml`), `app-defaults/${app.defaults}.yaml`);
    for (const environment of environments) {
      assert.ok(existsSync(`${ROOT}environments/${environment}/values/${app.name}.yaml`), `${environment}/values/${app.name}.yaml`);
    }
    // CI pushes the registry's repository, and the pod pulls the one in the values.
    assert.equal(effectiveValues(app.name).image.repository.split('/').at(-1), app.image);
  });
}

test('every values file belongs to an app of the registry', () => {
  for (const environment of environments) {
    const named = readdirSync(`${ROOT}environments/${environment}/values`).map((file) => file.replace(/\.yaml$/, ''));
    assert.deepEqual(sorted(named), sorted(DEPLOYED_APP_NAMES), environment);
  }
});
