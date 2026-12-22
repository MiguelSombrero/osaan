// Runs against bare repositories, like record-image-tags.test.mjs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { appsToBuild, buildMatrix } from './changed-apps.mjs';
import { APP_NAMES, SERVICE_APPS } from './apps.mjs';
import { IMAGES_BRANCH, parseImages, recordImageTags, withTags } from './record-image-tags.mjs';
import { bareRepository, clone, commitTo, git, scratchDirectory } from './test-support/git.mjs';

const SCRIPT = fileURLToPath(new URL('./changed-apps.mjs', import.meta.url));
const SERVICES = SERVICE_APPS.map((app) => app.name);
const sorted = (list) => [...list].sort();

const scratch = scratchDirectory('changed-apps');

// A bare "GitHub" with dev.
function project() {
  const remote = bareRepository(scratch.path('origin'));
  let tip = null;
  let edits = 0;
  // A commit that changes `files`, on dev or, for a branch, on top of dev.
  const commit = (files, branch = 'dev') => {
    const text = `${++edits}\n`;
    const [sha] = commitTo(remote, branch, [{ files: Object.fromEntries(files.map((file) => [file, text])) }], { parent: tip });
    if (branch === 'dev') tip = sha;
    return sha;
  };
  return {
    remote,
    commit: (...files) => commit(files),
    commitOn: (branch, files) => commit(files, branch),
    // CI's checkout of dev as it is now.
    checkout: () => clone(remote, scratch.path('ci')),
    // What the record job has put on osaan-dev-images.
    record: (tags, extra = '') => commitTo(remote, IMAGES_BRANCH, [{ files: { 'images.yaml': `${withTags('', tags)}${extra}` } }], { parent: null }),
  };
}

const allAppsAt = (tag) => Object.fromEntries(APP_NAMES.map((app) => [app, tag]));
const SOURCES = ['microservices/pom.xml', ...SERVICES.map((s) => `microservices/${s}/src/Main.java`), 'ui/osaan-admin-ui/backend/app.js', 'ui/osaan-admin-ui/frontend/app.tsx', 'ui/osaan-ui/page.tsx'];

test('an app whose recorded image predates its last change is built, although the latest push touched only another app', () => {
  const p = project();
  const first = p.commit(...SOURCES);
  const second = p.commit('microservices/employee-service/src/Main.java'); // its build failed
  const third = p.commit('ui/osaan-ui/page.tsx'); // the push that triggers this run
  p.record(allAppsAt(first));
  assert.deepEqual(sorted(appsToBuild({ cwd: p.checkout(), sha: third })), ['employee-service', 'osaan-ui']);
  assert.notEqual(second, third);
});

test('an app whose recorded image already holds its last change is not built again', () => {
  const p = project();
  const first = p.commit(...SOURCES);
  const second = p.commit('microservices/employee-service/src/Main.java');
  const third = p.commit('ui/osaan-ui/page.tsx');
  p.record({ ...allAppsAt(first), 'employee-service': second });
  assert.deepEqual(appsToBuild({ cwd: p.checkout(), sha: third }), ['osaan-ui']);
});

test('a commit that was recorded after this run began counts, so the older run builds nothing it would only lose', () => {
  const p = project();
  const first = p.commit(...SOURCES);
  const second = p.commit('ui/osaan-ui/page.tsx');
  const cwd = p.checkout(); // dev as of `second`
  const third = p.commit('ui/osaan-ui/page.tsx');
  p.record({ ...allAppsAt(first), 'osaan-ui': third });
  assert.deepEqual(appsToBuild({ cwd, sha: second }), []);
});

test('a branch that still names a removed app does not stop the other apps from being compared', () => {
  const p = project();
  const first = p.commit(...SOURCES);
  const second = p.commit('ui/osaan-ui/page.tsx');
  p.record(allAppsAt(first), `  removed-app: "${first}"\n`);
  assert.deepEqual(appsToBuild({ cwd: p.checkout(), sha: second }), ['osaan-ui']);
});

test('an app that was never recorded, or recorded at a commit that is gone, is built', () => {
  const p = project();
  const first = p.commit(...SOURCES);
  const { 'osaan-ui': _, ...withoutUi } = allAppsAt(first);
  p.record({ ...withoutUi, 'osaan-admin-ui': 'f'.repeat(40) });
  assert.deepEqual(sorted(appsToBuild({ cwd: p.checkout(), sha: first })), ['osaan-admin-ui', 'osaan-ui']);
});

test('without the images branch every app is built', () => {
  const p = project();
  const first = p.commit(...SOURCES);
  assert.deepEqual(sorted(appsToBuild({ cwd: p.checkout(), sha: first })), sorted(APP_NAMES));
});

test('what each app is built from: the shared Maven files and core reach every service, the UIs and admin parts stay apart', () => {
  const cases = [
    [['microservices/osaan-core/src/Shared.java'], SERVICES],
    [['microservices/pom.xml'], SERVICES],
    [['microservices/Dockerfile'], SERVICES],
    [['microservices/.mvn/wrapper/maven-wrapper.properties'], SERVICES],
    [['microservices/mvnw'], SERVICES],
    [['microservices/skill-catalog-service/src/Main.java'], ['skill-catalog-service']],
    [['ui/osaan-admin-ui/backend/app.js'], ['osaan-admin-backend']],
    [['ui/osaan-admin-ui/frontend/app.tsx'], ['osaan-admin-ui']],
    [['ui/osaan-admin-ui/package.json'], []],
    [['ui/osaan-ui/page.tsx'], ['osaan-ui']],
    [['e2e/tests/osaan-ui.spec.ts'], ['osaan-admin-backend']],
    [['README.md', 'docs/architecture.md', 'e2e/README.md', 'charts/osaan-app/values.yaml'], []],
  ];
  const p = project();
  p.record(allAppsAt(p.commit(...SOURCES)));
  const changes = cases.map(([files], i) => p.commitOn(`case-${i}`, files));
  const cwd = p.checkout();
  cases.forEach(([files, expected], i) => {
    assert.deepEqual(sorted(appsToBuild({ cwd, sha: changes[i] })), sorted(expected), files.join(', '));
  });
});

test('the command writes the matrix output, and builds everything for a manual run', () => {
  const p = project();
  const first = p.commit(...SOURCES);
  const change = p.commit('microservices/employee-service/src/Main.java', 'ui/osaan-ui/page.tsx');
  p.record(allAppsAt(first));
  const run = (...args) => {
    const output = scratch.path('output');
    writeFileSync(output, '');
    execFileSync('node', [SCRIPT, '--sha', change, ...args], { cwd: p.checkout(), env: { ...process.env, GITHUB_OUTPUT: output } });
    return JSON.parse(readFileSync(output, 'utf8').match(/^matrix=(.*)\n$/)[1]);
  };
  assert.deepEqual(run(), [
    {
      app: 'employee-service',
      kind: 'service',
      image: 'osaan-employee-service',
      context: 'microservices/employee-service',
      dockerfile: 'microservices/Dockerfile',
      'test-directory': '',
    },
    { app: 'osaan-ui', kind: 'ui', image: 'osaan-ui', context: 'ui/osaan-ui', dockerfile: 'ui/osaan-ui/Dockerfile', 'test-directory': 'ui/osaan-ui' },
  ]);
  assert.deepEqual(run('--all').map((entry) => entry.app), APP_NAMES);
});

test('a new build-only service with no tag enters and is recorded from the CI matrix', () => {
  const name = 'project-service';
  const p = project();
  const oldCommit = p.commit(...SOURCES.filter((source) => !source.includes(name)));
  const newCommit = p.commit(`microservices/${name}/src/Main.java`);
  p.record(Object.fromEntries(APP_NAMES.filter((app) => app !== name).map((app) => [app, oldCommit])));
  const cwd = p.checkout();

  const matrix = buildMatrix(appsToBuild({ cwd, sha: newCommit }));
  assert.deepEqual(matrix.map((entry) => entry.app), [name]);
  recordImageTags({ cwd, tags: { [name]: newCommit } });

  assert.deepEqual(appsToBuild({ cwd, sha: newCommit }), []);
  assert.equal(parseImages(git(p.remote, 'show', `${IMAGES_BRANCH}:images.yaml`))[name], newCommit);
});
