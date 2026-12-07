// apps.json is the one list of the Osaan apps. What deploys, builds and verifies
// them must get every app from it, and every entry must have the files those
// need: a mismatch would show only after merge, as an image that is built and
// never deployed, or deployed and never verified.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APP_NAMES, APPS } from './apps.mjs';
import { appsToBuild, buildMatrix } from './changed-apps.mjs';
import { selectApps } from './cluster-verify.mjs';
import { APP_NAMES as RENDERED, effectiveValues } from './render-chart.mjs';
import { selectComponents } from './verify.mjs';
import { parseYaml } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const sorted = (list) => [...list].sort();
const environments = readdirSync(`${ROOT}environments`);

test('the ApplicationSets render one Application for every app of the registry, and no other', () => {
  assert.deepEqual(sorted(RENDERED), sorted(APP_NAMES));
  assert.equal(new Set(APP_NAMES).size, APP_NAMES.length, 'no app is listed twice');
});

test("build.yml builds the registry's apps, from the matrix the script writes", () => {
  const matrix = buildMatrix(appsToBuild({ sha: 'unused', all: true }));
  assert.deepEqual(matrix.map((entry) => entry.app), APP_NAMES);
  const { jobs } = parseYaml(readFileSync(`${ROOT}.github/workflows/build.yml`, 'utf8'));
  assert.equal(jobs['build-and-push'].strategy.matrix.image, '${{ fromJson(needs.detect-changes.outputs.matrix) }}');
});

test("cluster-verify deploys the registry's apps, all of them when the registry changes", () => {
  for (const file of ['charts/osaan-app/Chart.yaml', 'apps.json']) assert.deepEqual(selectApps([file]).apps, APP_NAMES, file);
});

for (const app of APPS) {
  test(`${app.name} has its source, Dockerfile, values in every environment and checks in make verify`, () => {
    assert.ok(existsSync(`${ROOT}${app.source}`), app.source);
    assert.ok(existsSync(`${ROOT}${app.dockerfile}`), app.dockerfile);
    for (const environment of environments) {
      for (const file of [`values/${app.name}.yaml`, `app-defaults/${app.defaults}.yaml`]) {
        assert.ok(existsSync(`${ROOT}environments/${environment}/${file}`), `${environment}/${file}`);
      }
    }
    // CI pushes the registry's repository, and the pod pulls the one in the values.
    assert.equal(effectiveValues(app.name).image.repository.split('/').at(-1), app.image);
    assert.notDeepEqual(selectComponents([`${app.source}/changed`]), ['scripts'], `a change in ${app.source} is verified`);
  });
}

test('every values file belongs to an app of the registry', () => {
  for (const environment of environments) {
    const named = readdirSync(`${ROOT}environments/${environment}/values`).map((file) => file.replace(/\.yaml$/, ''));
    assert.deepEqual(sorted(named), sorted(APP_NAMES), environment);
  }
});
