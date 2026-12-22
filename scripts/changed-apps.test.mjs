// Runs against bare repositories, like record-image-tags.test.mjs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { appsToBuild, buildMatrix } from './changed-apps.mjs';
import { APP_NAMES, SERVICE_APPS } from './apps.mjs';
import { IMAGES_BRANCH, parseImages, recordImageTags, withTags } from './record-image-tags.mjs';

const SCRIPT = fileURLToPath(new URL('./changed-apps.mjs', import.meta.url));
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const SERVICES = SERVICE_APPS.map((app) => app.name);
const sorted = (list) => [...list].sort();

let scratch;
let counter = 0;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'changed-apps-'));
});
after(() => rmSync(scratch, { recursive: true, force: true }));

// A bare "GitHub" with dev, and a work tree that pushes to it.
function project() {
  const remote = join(scratch, `origin-${++counter}`);
  git(scratch, 'init', '--quiet', '--bare', '--initial-branch=dev', remote);
  const work = join(scratch, `work-${counter}`);
  git(scratch, 'clone', '--quiet', remote, work);
  git(work, 'config', 'user.name', 'tester');
  git(work, 'config', 'user.email', 'tester@example.com');
  const commit = (...files) => {
    for (const file of files) {
      mkdirSync(dirname(join(work, file)), { recursive: true });
      writeFileSync(join(work, file), `${file} ${Math.random()}\n`);
    }
    git(work, 'add', '-A');
    git(work, 'commit', '--quiet', '-m', files.join(' '));
    git(work, 'push', '--quiet', 'origin', 'dev');
    return git(work, 'rev-parse', 'HEAD');
  };
  // CI's checkout of dev at `sha`.
  const checkout = () => {
    const dir = join(scratch, `ci-${++counter}`);
    git(scratch, 'clone', '--quiet', remote, dir);
    return dir;
  };
  // What the record job has put on osaan-dev-images.
  const record = (tags, extra = '') => {
    const side = join(scratch, `side-${++counter}`);
    git(scratch, 'clone', '--quiet', remote, side);
    git(side, 'config', 'user.name', 'tester');
    git(side, 'config', 'user.email', 'tester@example.com');
    git(side, 'checkout', '--quiet', '--orphan', IMAGES_BRANCH);
    git(side, 'rm', '-rf', '--quiet', '.');
    writeFileSync(join(side, 'images.yaml'), `${withTags('', tags)}${extra}`);
    git(side, 'add', 'images.yaml');
    git(side, 'commit', '--quiet', '-m', 'record');
    git(side, 'push', '--quiet', '--force', 'origin', IMAGES_BRANCH);
  };
  return { commit, checkout, record, remote };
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
  for (const [files, expected] of cases) {
    const p = project();
    const first = p.commit(...SOURCES);
    p.record(allAppsAt(first));
    const change = p.commit(...files);
    assert.deepEqual(sorted(appsToBuild({ cwd: p.checkout(), sha: change })), sorted(expected), files.join(', '));
  }
});

test('the command writes the matrix output, and builds everything for a manual run', () => {
  const p = project();
  const first = p.commit(...SOURCES);
  const change = p.commit('microservices/employee-service/src/Main.java', 'ui/osaan-ui/page.tsx');
  p.record(allAppsAt(first));
  const run = (...args) => {
    const output = join(scratch, `output-${++counter}`);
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
