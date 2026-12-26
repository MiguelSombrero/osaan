import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPONENTS, needsNpmCi, parseArgs, selectComponents } from './verify.mjs';
import { DEPLOYED_SERVICE_APPS, SERVICE_APPS } from './apps.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ALL = COMPONENTS.map((c) => c.name);
// The scripts component runs on every change, and a manifest also selects renovate, so the
// mapping tests name the other components a file selects.
const selectedBesidesScripts = (files) => selectComponents(files).filter((name) => !['scripts', 'renovate', 'maven-retry'].includes(name));
const SERVICES = SERVICE_APPS.map((app) => app.name);

test('the e2e check lists every Playwright config, and config or pin changes check the workflows', () => {
  const configs = readdirSync(new URL('../e2e', import.meta.url)).filter((f) => /^playwright.*config\.ts$/.test(f));
  const lists = COMPONENTS.find((c) => c.name === 'e2e').steps.filter((s) => s.args?.includes('--list'));
  const listed = lists.map((s) => (s.args.includes('--config') ? s.args[s.args.indexOf('--config') + 1] : 'playwright.config.ts'));
  assert.deepEqual(listed.sort(), configs.sort());
  for (const config of configs) assert.deepEqual(selectedBesidesScripts([`e2e/${config}`]), ['e2e'], config);
  assert.deepEqual(selectedBesidesScripts(['e2e/package-lock.json']), ['e2e']);
});

// Its tests read files all over the repository (the realm, the smoke test, the
// Dockerfiles, the Helm values), and a list of them went stale: a change to a
// file the list lacked passed, and the next pull request failed for it.
test('the scripts component runs on every change, whatever file it is, and on none when nothing changed', () => {
  for (const file of [
    'keycloak/realms/osaan-realm.json',
    'e2e/tests/smoke/smoke.spec.ts',
    'ui/osaan-ui/.dockerignore',
    'ui/osaan-ui/nginx.conf.template',
    'microservices/osaan-core/src/main/resources/osaan-defaults.yaml',
    'LICENSE',
  ]) {
    assert.ok(selectComponents([file]).includes('scripts'), file);
  }
  assert.deepEqual(selectComponents([]), []);
});

test('Renovate runs for every file renovate.json points it at, and for the manifests its managers find by name', () => {
  const { argocd, kubernetes, customManagers } = JSON.parse(readFileSync(join(ROOT, 'renovate.json'), 'utf8'));
  const patterns = [argocd, kubernetes, ...customManagers].flatMap((manager) => manager.managerFilePatterns);
  const files = patterns.map((pattern) => pattern.replaceAll('*', 'x'));
  for (const file of [...files, 'renovate.json', 'docker-compose.yaml', 'e2e/package.json', 'microservices/pom.xml', 'ui/osaan-ui/Dockerfile']) {
    assert.ok(selectComponents([file]).includes('renovate'), file);
  }
  for (const file of ['microservices/.mvn/maven.config', 'microservices/mvnw']) assert.ok(selectComponents([file]).includes('maven-retry'), file);
  assert.deepEqual(selectComponents(['docs/architecture.md', 'ui/osaan-ui/README.md']), ['scripts', 'osaan-ui']);
});

test('a change inside one service selects that service', () => {
  assert.deepEqual(selectedBesidesScripts(['microservices/employee-service/src/main/java/A.java']), ['employee-service']);
});

test('a change in osaan-core selects osaan-core and every service that depends on it', () => {
  assert.deepEqual(
    selectedBesidesScripts(['microservices/osaan-core/pom.xml']).sort(),
    ['osaan-core', ...SERVICES].sort(),
  );
});

test('shared Java values select every service configuration test', () => {
  assert.deepEqual(selectedBesidesScripts(['environments/osaan-dev/app-defaults/java-service.yaml']).sort(), SERVICES.toSorted());
});

test('each Orval spec selects osaan-ui', () => {
  const config = readFileSync(join(ROOT, 'ui/osaan-ui/orval.config.ts'), 'utf8');
  const specs = Array.from(config.matchAll(/['"]([^'"]+\/openapi\/[^'"]+\.json)['"]/g), ([, spec]) => spec);
  assert.ok(specs.length > 0);
  for (const spec of specs) {
    assert.ok(selectedBesidesScripts([`microservices/${spec}`]).includes('osaan-ui'), spec);
  }
});

test('a change to an OpenAPI spec selects its service and the UIs that generate from it', () => {
  for (const [spec, ...selected] of [
    ['skill-catalog-service/openapi/admin.json', 'skill-catalog-service', 'admin-frontend'],
    ['skill-catalog-service/openapi/public.json', 'skill-catalog-service', 'admin-frontend', 'osaan-ui'],
    ['competence-profile-service/openapi/competence-profile.json', 'competence-profile-service', 'osaan-ui'],
    ['competence-matching-service/openapi/subscriptions.json', 'competence-matching-service', 'osaan-ui'],
    ['project-service/openapi/projects.json', 'project-service', 'osaan-ui'],
  ]) {
    assert.deepEqual(selectedBesidesScripts([`microservices/${spec}`]).sort(), selected.sort(), spec);
  }
});

test('osaan-ui checks that its generated code is what the specs give', () => {
  const steps = COMPONENTS.find((c) => c.name === 'osaan-ui').steps;
  const drift = steps.find((s) => s.kind === 'generated-unchanged');
  assert.deepEqual(drift.generate.args, ['run', 'generate:client']);
  assert.equal(drift.path, 'src/api/generated');
  assert.ok(steps.indexOf(drift) < steps.findIndex((s) => s.args?.includes('type-check')));
});

test('a change to the gate itself selects every component', () => {
  for (const file of ['Makefile', '.node-version', 'scripts/verify.mjs', '.github/workflows/verify.yml', '.github/workflows/build.yml']) {
    assert.deepEqual(selectComponents([file]), ALL, file);
  }
});

test('a change to the admin UI root package selects both admin UI packages', () => {
  assert.deepEqual(selectedBesidesScripts(['ui/osaan-admin-ui/package.json']), ['admin-backend', 'admin-frontend']);
});

test('a UI Dockerfile change selects its component', () => {
  for (const [file, component] of [
    ['ui/osaan-ui/Dockerfile', 'osaan-ui'],
    ['ui/osaan-admin-ui/backend/Dockerfile', 'admin-backend'],
    ['ui/osaan-admin-ui/frontend/Dockerfile', 'admin-frontend'],
  ]) {
    assert.deepEqual(selectedBesidesScripts([file]), [component], file);
  }
});

test('a service values change also verifies the service, whose configuration test reads them', () => {
  for (const { name } of DEPLOYED_SERVICE_APPS) {
    assert.deepEqual(selectedBesidesScripts([`environments/osaan-dev/values/${name}.yaml`]), [name]);
  }
});

test('a parent POM or wrapper change verifies every Maven module', () => {
  const modules = ['osaan-core', ...SERVICES];
  for (const file of [
    'microservices/pom.xml',
    'microservices/mvnw',
    'microservices/mvnw.cmd',
    'microservices/.mvn/wrapper/maven-wrapper.properties',
  ]) {
    assert.deepEqual(selectedBesidesScripts([file]), modules, file);
  }
});

test('components come back in the declared order, each once', () => {
  const selected = selectComponents(['ui/osaan-ui/src/a.ts', 'scripts/x.mjs', 'ui/osaan-ui/src/b.ts']);
  assert.deepEqual(selected, ['scripts', 'osaan-ui']);
});

test('parseArgs reads --only, --changed and --list', () => {
  assert.deepEqual(parseArgs([]), { only: null, changed: null, list: false });
  assert.deepEqual(parseArgs(['--only', 'osaan-ui,e2e']), { only: ['osaan-ui', 'e2e'], changed: null, list: false });
  assert.deepEqual(parseArgs(['--changed', 'origin/dev', '--list']), { only: null, changed: 'origin/dev', list: true });
});

test('a base commit the clone does not have plans every component instead of failing', () => {
  // A push to dev plans from the commit before it; a first push has the all-zero id.
  const out = execFileSync('node', ['scripts/verify.mjs', '--changed', '0'.repeat(40), '--list'], { cwd: ROOT, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(out), ALL);
});

test('parseArgs rejects an unknown component, an unknown flag and a missing value', () => {
  assert.throws(() => parseArgs(['--only', 'frontend']), /unknown component "frontend"/);
  assert.throws(() => parseArgs(['--fast']), /Unknown option '--fast'/);
  assert.throws(() => parseArgs(['--changed']), /'--changed <value>' argument missing/);
  assert.throws(() => parseArgs(['--only', '']), /--only needs a value/);
});

test('npm ci runs in CI, with no node_modules, or when the lockfile is newer than the install', () => {
  assert.equal(needsNpmCi({ ci: true, installedAt: 200, lockfileAt: 100 }), true);
  assert.equal(needsNpmCi({ ci: false, installedAt: null, lockfileAt: 100 }), true);
  assert.equal(needsNpmCi({ ci: false, installedAt: 100, lockfileAt: 200 }), true);
  assert.equal(needsNpmCi({ ci: false, installedAt: 200, lockfileAt: 100 }), false);
});

test('a change to the Compose realm verifies the components whose tests read it', () => {
  assert.deepEqual(selectedBesidesScripts(['keycloak/realms/osaan-realm.json']).sort(), ['admin-backend', 'osaan-core']);
});

for (const path of ['platform/postgres/postgres.yaml', 'keycloak-realm/sync-job.yaml']) {
  test(`staging changes to ${path} select Renovate`, () => {
    assert.ok(selectComponents([`environments/osaan-staging/${path}`]).includes('renovate'));
  });
}
