// Which image each Osaan app runs: an immutable tag that names the commit,
// recorded by CI in images.yaml on the osaan-dev-images branch, which the
// ArgoCD applications read next to the chart and values from dev. Nothing
// follows `latest`.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { IMAGE_APPS, IMAGES_BRANCH, withTags } from './record-image-tags.mjs';
import { appValues, chartDir, renderDeployment } from './render-chart.mjs';
import { readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const SHA = (c) => c.repeat(40);

const filesUnder = (dir, pattern) =>
  readdirSync(join(ROOT, dir), { recursive: true }).filter((f) => pattern.test(f)).map((f) => `${dir}/${f}`);
const APPLICATION_FILES = filesUnder('argocd', /\.ya?ml$/);
const VALUES_FILES = [...filesUnder('environments/osaan-dev/values', /\.ya?ml$/), 'charts/osaan-microservice/values.yaml', 'charts/osaan-ui/values.yaml'];
const BUILD = '.github/workflows/build.yml';
const UI_BUILD_FILE = '.github/workflows/build-ui-image.yml';
const REPOSITORY = 'https://github.com/MiguelSombrero/osaan.git';

const SERVICES = ['employee-service', 'skill-catalog-service', 'competence-profile-service', 'competence-matching-service'];
const CHART = (app) => (SERVICES.includes(app) ? 'osaan-microservice' : 'osaan-ui');

// --- no latest ---------------------------------------------------------------

// Whether text pins an image to `latest`, as a tag value, a Helm parameter or
// the end of an image reference. Comments may mention it.
function usesLatest(text) {
  const code = text.split('\n').map((line) => line.replace(/(^|\s)#.*$/, '$1')).join('\n');
  return /\btag\s*[:=]\s*["']?latest\b/i.test(code) || /[\w}/)-]:latest\b/i.test(code);
}

test('a latest tag is recognised in values, Helm parameters, image references and workflow tags', () => {
  for (const text of [
    'image:\n  tag: latest\n',
    'image:\n  tag: "latest"\n',
    "image:\n  tag: 'latest'\n",
    'helm:\n  parameters:\n    - name: image.tag\n      value: latest\n  other: --set image.tag=latest\n',
    'image: miguelsombrero/osaan-ui:latest\n',
    'tags: |\n  ${{ secrets.DOCKERHUB_USERNAME }}/osaan-ui:latest\n',
    'annotations:\n  x: "{{alias}}={{image}}:latest"\n',
  ]) {
    assert.ok(usesLatest(text), text);
  }
});

test('a commit tag, an empty tag and a comment about latest are not a latest tag', () => {
  for (const text of [
    `image:\n  tag: ${SHA('a')}\n`,
    'image:\n  tag: ""\n',
    '# CI no longer pushes latest\nimage:\n  repository: a/b\n',
    'tags: |\n  ${{ secrets.DOCKERHUB_USERNAME }}/osaan-ui:${{ github.sha }}\n',
    'description: the latest release notes\n',
  ]) {
    assert.ok(!usesLatest(text), text);
  }
});

for (const file of [...APPLICATION_FILES, ...VALUES_FILES, BUILD, UI_BUILD_FILE]) {
  test(`${file} uses no latest tag`, () => {
    assert.ok(!usesLatest(read(file)), `${file} pins an image to latest`);
  });
}

// --- the Applications get the tags from the branch ----------------------------

// The tag comes from a git files generator on the branch, not from a second
// source with `ref: images`: Argo CD (3.3 to 3.6) rejects a source that
// references another revision of the repository it renders from.
const appSets = APPLICATION_FILES.flatMap((f) => readYamlDocuments(join(ROOT, f))).filter((d) => d.kind === 'ApplicationSet');
const generated = (set) => {
  const [list, git] = set.spec.generators[0].matrix.generators;
  return { services: list.list.elements.map((e) => e.service), git: git.git };
};

test('the two ApplicationSets generate every Osaan app', () => {
  assert.equal(appSets.filter((s) => s.spec.template.spec.project === 'osaan').length, 2);
  assert.deepEqual(appSets.flatMap((s) => generated(s).services).sort(), [...IMAGE_APPS].sort());
});

for (const set of appSets) {
  const name = set.metadata.name;
  const { template } = set.spec;

  // The contract with record-image-tags.mjs: the file, the branch and the key it writes.
  test(`${name}: the chart and values come from dev and the tag from ${IMAGES_BRANCH}`, () => {
    const { services, git } = generated(set);
    assert.ok(services.length > 0);
    assert.deepEqual(set.spec.generators.length, 1);
    assert.deepEqual(git, { repoURL: REPOSITORY, revision: IMAGES_BRANCH, files: [{ path: 'images.yaml' }] });
    const { source } = template.spec;
    assert.equal(template.spec.sources, undefined);
    assert.equal(source.repoURL, REPOSITORY);
    assert.equal(source.targetRevision, 'dev');
    assert.match(source.path, /^charts\/osaan-(microservice|ui)$/);
    assert.deepEqual(source.helm.valueFiles, ['/environments/osaan-dev/values/{{.service}}.yaml']);
    // forceString keeps a tag of only digits a string.
    assert.deepEqual(source.helm.parameters, [{ name: 'image.tag', value: '{{ index .images .service }}', forceString: true }]);
  });

}

test('the file the generator reads has a tag, as text, for every service an ApplicationSet generates', () => {
  withImagesFile((file, tags) => {
    const { images } = readYamlDocuments(file)[0];
    for (const set of appSets) for (const service of generated(set).services) assert.equal(images[service], tags[service], service);
  });
});

// --- the charts take the tag from images.yaml ---------------------------------

function withImagesFile(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'image-tags-'));
  try {
    const tags = Object.fromEntries(IMAGE_APPS.map((app, i) => [app, SHA('0123456'[i])]));
    const file = join(dir, 'images.yaml');
    writeFileSync(file, withTags('', tags));
    return fn(file, tags);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('every app runs the tag images.yaml names for it, on its own repository', () => {
  withImagesFile((file, tags) => {
    const { images } = readYamlDocuments(file)[0];
    for (const app of IMAGE_APPS) {
      // What the Application's parameter gives the chart.
      const container = renderDeployment(app, { chart: CHART(app), setString: [`image.tag=${images[app]}`] }).spec.template.spec.containers[0];
      assert.match(container.image, new RegExp(`^miguelsombrero/osaan-[a-z-]+:${tags[app]}$`), app);
    }
  });
});

test('an app that has no tag fails to render instead of falling back to latest', () => {
  for (const app of ['employee-service', 'osaan-ui']) {
    const result = spawnSync('helm', ['template', app, chartDir(CHART(app)), '-f', appValues(app)], { encoding: 'utf8' });
    assert.notEqual(result.status, 0, app);
    assert.match(result.stderr, new RegExp(`no image tag for ${app}`), app);
  }
});

// --- build.yml records the tags --------------------------------------------------

const workflow = read(BUILD);
const job = (name) => workflow.match(new RegExp(`^  ${name}:\\n(?:(?:    .*)?\\n)+`, 'm'))?.[0];
const BUILD_JOBS = ['build-and-push-services', 'build-and-push-admin-backend', 'build-and-push-admin-ui', 'build-and-push-osaan-ui'];
const UI_BUILD = read(UI_BUILD_FILE);

test('only the job that records the tags may write to the repository, and it does not build', () => {
  assert.equal([...workflow.matchAll(/contents: write/g)].length, 1);
  assert.doesNotMatch(UI_BUILD, /contents: write/);
  assert.doesNotMatch(workflow.split(/^jobs:/m)[0], /permissions:/, 'no workflow-wide permissions');
  const record = job('record-image-tags');
  assert.ok(record, 'there is a record-image-tags job');
  assert.match(record, /permissions:\n {6}contents: write\n/);
  assert.doesNotMatch(record, /docker\/|mvnw|npm /);
  for (const name of ['detect-changes', ...BUILD_JOBS]) {
    assert.doesNotMatch(job(name), /contents: write/, name);
  }
});

test('the record job waits for every build, runs on dev only, and records what the legs marked as pushed', () => {
  const record = job('record-image-tags');
  for (const name of ['detect-changes', ...BUILD_JOBS]) assert.match(record, new RegExp(`^ {6}- ${name}$`, 'm'), name);
  assert.match(record, /^ {4}if: .*!cancelled\(\).*refs\/heads\/dev/m, 'it runs although another app failed to build, but not for a dispatch from another branch');
  assert.match(record, /node scripts\/record-image-tags\.mjs --sha "\$SHA" --pushed pushed/);
  assert.match(record, /fetch-depth: 0/, 'the script compares commits, so it needs the history');
});

test('every image a leg pushes is marked under the name of the app the record job will record', () => {
  const marked = new Set();
  for (const [, name, path] of workflow.matchAll(/name: pushed-(.+)\n\s+path: (.+)\n/g)) {
    assert.equal(path, `pushed/${name}`, 'the artifact holds the marker file of the same name');
    if (name === '${{ matrix.service }}') SERVICES.forEach((service) => marked.add(service));
    else marked.add(name);
  }
  assert.match(workflow, /touch "pushed\/\$\{\{ matrix\.service \}\}"/);

  // The UI images are marked by the workflow they call, under the app they name.
  assert.match(UI_BUILD, /name: pushed-\$\{\{ inputs\.app \}\}\n\s+path: pushed\/\$\{\{ inputs\.app \}\}\n/);
  assert.match(UI_BUILD, /touch "pushed\/\$\{\{ inputs\.app \}\}"/);
  for (const [, app] of workflow.matchAll(/^ {6}app: (.+)$/gm)) marked.add(app);
  assert.deepEqual([...marked].sort(), [...IMAGE_APPS].sort());
});
