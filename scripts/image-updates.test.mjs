// How the images CI publishes from dev reach k3d: Image Updater writes the
// digest it finds to the Application in the cluster, not to git, and the
// ApplicationSet that generates the Application leaves those parameters alone.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ANNOTATION = 'argocd-image-updater.argoproj.io';
const APPSETS = ['microservices-appset.yaml', 'ui-appset.yaml'];

const fromRoot = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
let decoder;

before(() => {
  // Let Helm parse the YAML offline, without a cluster or a YAML package.
  decoder = mkdtempSync(join(tmpdir(), 'image-updates-'));
  mkdirSync(join(decoder, 'templates'));
  writeFileSync(join(decoder, 'Chart.yaml'), 'apiVersion: v2\nname: decoder\nversion: 0.1.0\n');
  writeFileSync(join(decoder, 'templates/manifest.yaml'), '{{ .Values.manifest | fromYaml | mustToJson }}\n');
});

after(() => {
  if (decoder) rmSync(decoder, { recursive: true, force: true });
});

function appSet(file) {
  const input = join(decoder, 'input.yaml');
  // The generator's {{service}} placeholders are strings to YAML, quoted or not.
  writeFileSync(input, readFileSync(fromRoot(`manifests/argocd-apps/${file}`), 'utf8'));
  const json = execFileSync('helm', ['template', 'decoder', decoder, '--set-file', `manifest=${input}`], { encoding: 'utf8' });
  return JSON.parse(json.replace(/^---\r?\n# Source: [^\n]*\n/, ''));
}

const pins = (files) => files.filter((f) => /^\.argocd-source(-.*)?\.yaml$/.test(basename(f)));

function appSetProblems(manifest) {
  const problems = [];
  const { annotations = {} } = manifest.spec.template.metadata;
  const method = annotations[`${ANNOTATION}/write-back-method`];
  if (method !== 'argocd') problems.push(`write-back method is ${method}, not argocd`);
  for (const key of Object.keys(annotations)) {
    if (key.startsWith(`${ANNOTATION}/git-`)) problems.push(`${key} configures git write-back`);
  }
  // A rule with a name would cover that Application only.
  const ignored = (manifest.spec.ignoreApplicationDifferences ?? [])
    .filter((rule) => !rule.name)
    .flatMap((rule) => rule.jsonPointers ?? []);
  if (!ignored.includes('/spec/source/helm/parameters')) {
    problems.push('the ApplicationSet would remove the image parameters Image Updater sets');
  }
  if (manifest.spec.template.spec.source.helm?.parameters) {
    problems.push('the template sets Helm parameters, which are ignored on existing Applications');
  }
  return problems;
}

const GOOD = {
  spec: {
    ignoreApplicationDifferences: [{ jsonPointers: ['/spec/source/helm/parameters'] }],
    template: {
      metadata: { annotations: { [`${ANNOTATION}/write-back-method`]: 'argocd' } },
      spec: { source: { helm: { valueFiles: ['values/a.yaml'] } } },
    },
  },
};

test('a digest pin is recognized wherever it is in a chart', () => {
  const files = ['osaan-ui/.argocd-source-osaan-ui.yaml', 'a/b/.argocd-source.yaml', 'osaan-ui/values.yaml'];
  assert.deepEqual(pins(files), files.slice(0, 2));
});

test('git write-back, or an ApplicationSet that owns the parameters, is a problem', () => {
  assert.deepEqual(appSetProblems(GOOD), []);
  const git = structuredClone(GOOD);
  git.spec.template.metadata.annotations = {
    [`${ANNOTATION}/write-back-method`]: 'git:secret:argocd/git-creds',
    [`${ANNOTATION}/git-branch`]: 'dev',
  };
  assert.equal(appSetProblems(git).length, 2);
  const owned = structuredClone(GOOD);
  owned.spec.ignoreApplicationDifferences = [{ name: 'one-app', jsonPointers: ['/spec/source/helm/parameters'] }];
  assert.match(appSetProblems(owned)[0], /remove the image parameters/);
});

test('no digest pin is left in charts/', () => {
  assert.deepEqual(pins(readdirSync(fromRoot('charts'), { recursive: true })), []);
});

for (const file of APPSETS) {
  test(`${file} has Image Updater write digests to the Applications and keeps them`, () => {
    const manifest = appSet(file);
    assert.equal(manifest.kind, 'ApplicationSet');
    assert.deepEqual(appSetProblems(manifest), []);
  });
}
