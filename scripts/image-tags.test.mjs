import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APPS, DEPLOYED_APP_NAMES as APP_NAMES, REGISTRY_FILE } from './apps.mjs';
import { applicationsIn } from './memory-budget.mjs';
import { IMAGES_BRANCH, withTags } from './record-image-tags.mjs';
import { APP_CHART, applicationOf, renderDeployment, valueFiles } from './render-chart.mjs';
import { readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const SHA = (c) => c.repeat(40);

const filesUnder = (dir, pattern) =>
  readdirSync(join(ROOT, dir), { recursive: true }).filter((f) => pattern.test(f)).map((f) => `${dir}/${f}`);
const APPLICATION_FILES = filesUnder('argocd', /\.ya?ml$/);
const VALUES_FILES = [...filesUnder('environments/osaan-dev/values', /\.ya?ml$/), 'charts/osaan-app/values.yaml'];
const BUILD = '.github/workflows/build.yml';
const IMAGE_BUILD_FILE = '.github/workflows/build-image.yml';
const REPOSITORY = 'https://github.com/MiguelSombrero/osaan.git';


// Comments may mention `latest`.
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

for (const file of [...APPLICATION_FILES, ...VALUES_FILES, BUILD, IMAGE_BUILD_FILE]) {
  test(`${file} uses no latest tag`, () => {
    assert.ok(!usesLatest(read(file)), `${file} pins an image to latest`);
  });
}

// Not a second `ref: images` source: Argo CD (3.3 to 3.6) rejects another
// revision of the repository it renders from.
// Staging's reads its images from release.yaml: scripts/staging-applications.test.mjs.
const appSets = APPLICATION_FILES.flatMap((f) => readYamlDocuments(join(ROOT, f)))
  .filter((d) => d.kind === 'ApplicationSet' && d.spec.template.spec.project === 'osaan');
function gitGenerators(generators) {
  return generators.flatMap((generator) => generator.matrix
    ? gitGenerators(generator.matrix.generators)
    : (generator.git ? [generator.git] : []));
}

test('the two ApplicationSets take every Osaan app from the registry', () => {
  assert.equal(appSets.length, 2);
  assert.deepEqual(appSets.map((s) => s.spec.generators[0].selector.matchLabels.kind).sort(), ['service', 'ui']);
});

for (const set of appSets) {
  const name = set.metadata.name;
  const { template } = set.spec;

  // The contract with record-image-tags.mjs: the file, the branch and the key it writes.
  test(`${name}: the registry, the chart and values come from dev and the tag from ${IMAGES_BRANCH}`, () => {
    assert.deepEqual(set.spec.generators.length, 1);
    const { source } = template.spec;
    const [registry, images] = gitGenerators(set.spec.generators);
    // The registry is read at the revision the chart and values are read at.
    assert.deepEqual(registry, { repoURL: REPOSITORY, revision: source.targetRevision, pathParamPrefix: 'registry', files: [{ path: REGISTRY_FILE }] });
    assert.deepEqual(images, { repoURL: REPOSITORY, revision: IMAGES_BRANCH, files: [{ path: 'images.yaml' }] });
    assert.equal(template.spec.sources, undefined);
    assert.equal(source.repoURL, REPOSITORY);
    assert.equal(source.targetRevision, 'dev');
    assert.equal(source.path, APP_CHART);
    assert.equal(source.helm.valueFiles.at(-1), '/environments/osaan-dev/values/{{.name}}.yaml', 'the app\'s own file comes last');
    // forceString keeps a tag of only digits a string.
    assert.deepEqual(source.helm.parameters, [{ name: 'image.tag', value: '{{ index .images .name }}', forceString: true }]);
  });
}

test('an untagged service waits for its image without blocking a tagged sibling', () => {
  const appSet = appSets.find((set) => set.metadata.name === 'osaan-microservices');
  const project = { ...APPS.find((app) => app.name === 'project-service'), defaults: 'java-service' };
  delete project.buildOnly;
  const employee = APPS.find((app) => app.name === 'employee-service');
  const images = { [employee.name]: SHA('a') };
  const registry = [employee, project];
  const render = () => applicationsIn([appSet], { read: (revision) => revision === IMAGES_BRANCH ? { images } : registry });

  assert.deepEqual(render().map((app) => app.metadata.name), [employee.name]);
  images[project.name] = SHA('b');
  assert.deepEqual(render().map(({ spec }) => spec.source.helm.parameters[0].value), [SHA('a'), SHA('b')]);
});

test('the file the generator reads has a tag, as text, for every app an ApplicationSet generates', () => {
  withImagesFile((file, tags) => {
    const { images } = readYamlDocuments(file)[0];
    for (const app of APP_NAMES) {
      assert.ok(applicationOf(app));
      assert.equal(images[app], tags[app], app);
    }
  });
});

function withImagesFile(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'image-tags-'));
  try {
    const tags = Object.fromEntries(APP_NAMES.map((app, i) => [app, SHA(i.toString(16))]));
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
    for (const app of APP_NAMES) {
      const container = renderDeployment(app, { setString: [`image.tag=${images[app]}`] }).spec.template.spec.containers[0];
      assert.match(container.image, new RegExp(`^miguelsombrero/osaan-[a-z-]+:${tags[app]}$`), app);
    }
  });
});

test('an app that has no tag fails to render instead of falling back to latest', () => {
  for (const app of ['employee-service', 'osaan-ui']) {
    const result = spawnSync('helm', ['template', app, join(ROOT, APP_CHART), ...valueFiles(app).flatMap((file) => ['-f', file])], { encoding: 'utf8' });
    assert.notEqual(result.status, 0, app);
    assert.match(result.stderr, new RegExp(`no image tag for ${app}`), app);
  }
});

const workflow = read(BUILD);
const job = (name) => workflow.match(new RegExp(`^  ${name}:\\n(?:(?:    .*)?\\n)+`, 'm'))?.[0];
const IMAGE_BUILD = read(IMAGE_BUILD_FILE);

test('only the job that records the tags may write to the repository, and it does not build', () => {
  assert.equal([...workflow.matchAll(/contents: write/g)].length, 1);
  assert.doesNotMatch(IMAGE_BUILD, /contents: write/);
  assert.doesNotMatch(workflow.split(/^jobs:/m)[0], /permissions:/, 'no workflow-wide permissions');
  const record = job('record-image-tags');
  assert.ok(record, 'there is a record-image-tags job');
  assert.match(record, /permissions:\n {6}contents: write\n/);
  assert.doesNotMatch(record, /docker\/|mvnw|npm /);
  for (const name of ['detect-changes', 'build-and-push']) {
    assert.doesNotMatch(job(name), /contents: write/, name);
  }
});

test('the record job waits for every build, runs on dev only, and records what the legs marked as pushed', () => {
  const record = job('record-image-tags');
  for (const name of ['detect-changes', 'build-and-push']) assert.match(record, new RegExp(`^ {6}- ${name}$`, 'm'), name);
  assert.match(record, /^ {4}if: .*!cancelled\(\).*refs\/heads\/dev/m, 'it runs although another app failed to build, but not for a dispatch from another branch');
  assert.match(record, /node scripts\/record-image-tags\.mjs --sha "\$SHA" --pushed pushed/);
  assert.match(record, /fetch-depth: 0/, 'the script compares commits, so it needs the history');
});

// The matrix names the app, and build-image.yml marks it under that name, for a
// service and for a UI.
test('every image a leg pushes is marked under the name of the app the record job will record', () => {
  assert.match(job('build-and-push'), /^ {6}app: \$\{\{ matrix\.image\.app \}\}$/m);
  const marks = [...IMAGE_BUILD.matchAll(/name: pushed-(.+)\n\s+path: (.+)\n/g)];
  assert.equal(marks.length, 2);
  for (const [, name, path] of marks) {
    assert.equal(name, '${{ inputs.app }}');
    assert.equal(path, `pushed/${name}`, 'the artifact holds the marker file of the same name');
  }
  assert.equal([...IMAGE_BUILD.matchAll(/touch "pushed\/\$\{\{ inputs\.app \}\}"/g)].length, 2);
});
