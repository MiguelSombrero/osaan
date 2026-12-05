import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPONENTS, TSCONFIG_FILE, needsNpmCi, parseArgs, selectComponents } from './verify.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ALL = COMPONENTS.map((c) => c.name);
const SERVICES = ['employee-service', 'skill-catalog-service', 'competence-profile-service', 'competence-matching-service'];

test('the e2e check lists every Playwright config, and config or pin changes check the workflows', () => {
  const configs = readdirSync(new URL('../e2e', import.meta.url)).filter((f) => /^playwright.*config\.ts$/.test(f));
  const lists = COMPONENTS.find((c) => c.name === 'e2e').steps.filter((s) => s.args?.includes('--list'));
  const listed = lists.map((s) => (s.args.includes('--config') ? s.args[s.args.indexOf('--config') + 1] : 'playwright.config.ts'));
  assert.deepEqual(listed.sort(), configs.sort());
  for (const config of configs) assert.deepEqual(selectComponents([`e2e/${config}`]), ['scripts', 'e2e'], config);
  assert.deepEqual(selectComponents(['e2e/package-lock.json']), ['scripts', 'e2e']);
});

test('a change inside one service selects only that service', () => {
  assert.deepEqual(selectComponents(['microservices/employee-service/src/main/java/A.java']), ['employee-service']);
});

test('a change in osaan-core selects osaan-core and every service that depends on it', () => {
  assert.deepEqual(
    selectComponents(['microservices/osaan-core/pom.xml']).sort(),
    ['osaan-core', ...SERVICES].sort(),
  );
});

test('a change to a skill catalog OpenAPI spec selects the service and admin frontend', () => {
  assert.deepEqual(
    selectComponents(['microservices/skill-catalog-service/openapi/admin.json']),
    ['skill-catalog-service', 'admin-frontend'],
  );
  assert.deepEqual(
    selectComponents(['microservices/skill-catalog-service/openapi/public.json']),
    ['skill-catalog-service', 'admin-frontend', 'osaan-ui'],
  );
  assert.deepEqual(selectComponents(['microservices/employee-service/openapi/public.json']), ['employee-service']);
});

test('a change to a spec the User UI generates from selects the service and osaan-ui', () => {
  assert.deepEqual(selectComponents(['microservices/skill-catalog-service/openapi/public.json']).sort(), [
    'admin-frontend',
    'osaan-ui',
    'skill-catalog-service',
  ]);
  assert.deepEqual(selectComponents(['microservices/competence-profile-service/openapi/competence-profile.json']), [
    'competence-profile-service',
    'osaan-ui',
  ]);
  assert.deepEqual(selectComponents(['microservices/competence-matching-service/openapi/subscriptions.json']), [
    'competence-matching-service',
    'osaan-ui',
  ]);
});

test('a spec the User UI does not consume does not select osaan-ui', () => {
  for (const file of [
    'microservices/skill-catalog-service/openapi/admin.json',
    'microservices/employee-service/openapi/public.json',
  ]) {
    assert.ok(!selectComponents([file]).includes('osaan-ui'), file);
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
  assert.deepEqual(selectComponents(['ui/osaan-admin-ui/package.json']), ['admin-backend', 'admin-frontend']);
});

test('Markdown changes select the scripts component for the repository link check', () => {
  assert.deepEqual(selectComponents(['docs/tasks/iteration-0.md']), ['scripts']);
  assert.deepEqual(selectComponents(['README.md']), ['scripts']);
  assert.deepEqual(selectComponents(['ui/osaan-ui/README.md']), ['scripts', 'osaan-ui']);
  const scripts = COMPONENTS.find((c) => c.name === 'scripts');
  assert.ok(scripts.steps.some((step) => step.args?.includes('scripts/check-markdown-links.mjs')));
});

test('a Renovate config-only change runs the scripts gate', () => {
  assert.deepEqual(selectComponents(['renovate.json']), ['scripts']);
});

test('a change to Compose or to a file that declares a k3d version selects the version check', () => {
  const files = [
    'docker-compose.yaml',
    'setup-cluster.sh',
    'environments/osaan-dev/platform/postgres/postgres.yaml',
    'argocd/apps/valkey-app.yaml',
  ];
  for (const file of files) assert.deepEqual(selectComponents([file]), ['scripts'], file);
  const scripts = COMPONENTS.find((c) => c.name === 'scripts');
  assert.ok(scripts.steps.some((s) => s.args?.includes('scripts/check-compose-versions.mjs')));
});

test('a change to a service image definition or its chart selects the image check', () => {
  for (const file of [
    'microservices/Dockerfile',
    'microservices/employee-service/Dockerfile',
    'charts/osaan-microservice/values.yaml',
    'charts/osaan-microservice/templates/deployment.yaml',
  ]) {
    assert.ok(selectComponents([file]).includes('scripts'), file);
  }
  assert.deepEqual(selectComponents(['microservices/Dockerfile']), ['scripts']);
});

test('a change to the UI chart selects its rollout tests', () => {
  for (const file of ['charts/osaan-ui/templates/deployment.yaml', 'environments/osaan-dev/values/osaan-ui.yaml']) {
    assert.deepEqual(selectComponents([file]), ['scripts'], file);
  }
});

test('a UI Dockerfile change selects its component and the shared image checks', () => {
  for (const [file, component] of [
    ['ui/osaan-ui/Dockerfile', 'osaan-ui'],
    ['ui/osaan-admin-ui/backend/Dockerfile', 'admin-backend'],
    ['ui/osaan-admin-ui/frontend/Dockerfile', 'admin-frontend'],
  ]) {
    assert.deepEqual(selectComponents([file]), ['scripts', component], file);
  }
});

test('a service values change also verifies the service, whose configuration test reads them', () => {
  for (const name of SERVICES) {
    assert.deepEqual(selectComponents([`environments/osaan-dev/values/${name}.yaml`]), ['scripts', name]);
  }
});

test('a parent POM or wrapper change verifies every Maven module', () => {
  const modules = ['osaan-core', 'employee-service', 'skill-catalog-service', 'competence-profile-service', 'competence-matching-service'];
  for (const file of [
    'microservices/pom.xml',
    'microservices/mvnw',
    'microservices/mvnw.cmd',
    'microservices/.mvn/wrapper/maven-wrapper.properties',
  ]) {
    assert.deepEqual(selectComponents([file]), modules, file);
  }
  for (const name of modules) {
    const component = COMPONENTS.find((c) => c.name === name);
    assert.equal(component.dir, 'microservices');
    assert.deepEqual(component.steps, [{
      cmd: './mvnw',
      args: ['-B', '--no-transfer-progress', '-pl', name, '-am', 'clean', 'verify'],
    }]);
  }
});

test('a file no component owns selects nothing', () => {
  assert.deepEqual(selectComponents(['LICENSE']), []);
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
  assert.throws(() => parseArgs(['--fast']), /unknown argument "--fast"/);
  assert.throws(() => parseArgs(['--changed']), /--changed needs a value/);
});

test('npm ci runs in CI, with no node_modules, or when the lockfile is newer than the install', () => {
  assert.equal(needsNpmCi({ ci: true, installedAt: 200, lockfileAt: 100 }), true);
  assert.equal(needsNpmCi({ ci: false, installedAt: null, lockfileAt: 100 }), true);
  assert.equal(needsNpmCi({ ci: false, installedAt: 100, lockfileAt: 200 }), true);
  assert.equal(needsNpmCi({ ci: false, installedAt: 200, lockfileAt: 100 }), false);
});

test('a change to the Compose realm verifies the components whose tests read it', () => {
  assert.deepEqual(selectComponents(['keycloak/realms/osaan-realm.json']).sort(), ['admin-backend', 'osaan-core']);
});

for (const name of ['admin-frontend', 'osaan-ui', 'e2e']) {
  test(`${name} pins TypeScript 6.0 and make verify type-checks it`, () => {
    const component = COMPONENTS.find((entry) => entry.name === name);
    const manifest = `${component.dir}/package.json`;
    const { scripts, devDependencies } = JSON.parse(readFileSync(join(ROOT, manifest), 'utf8'));
    assert.match(devDependencies?.typescript ?? '', /^6\.0\.\d+$/, `${manifest} must pin TypeScript 6.0`);
    assert.equal(scripts?.['type-check'], 'tsc --noEmit');
    assert.ok(
      component.steps.some((s) => s.cmd === 'npm' && s.args.join(' ') === 'run type-check'),
      `${name} runs npm run type-check`,
    );
    assert.ok(selectComponents([manifest]).includes('scripts'), `${manifest} selects the pin check`);
  });
}

test('repository tsconfigs do not suppress TypeScript deprecations', () => {
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' });
  for (const file of files.split('\0').filter((file) => TSCONFIG_FILE.test(file))) {
    const path = join(ROOT, file);
    if (!existsSync(path)) continue;
    // tsconfig supports comments. Keep quoted strings intact when removing them.
    const source = readFileSync(path, 'utf8').replace(/"(?:\\.|[^"\\])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g,
      (token) => token.startsWith('/') ? ' ' : token);
    for (const [, key, colon] of source.matchAll(/("(?:\\.|[^"\\])*")(\s*:)?/g)) {
      if (colon) assert.notEqual(JSON.parse(key), 'ignoreDeprecations', file);
    }
  }
});

test('a tsconfig change selects the shared deprecation check', () => {
  assert.deepEqual(selectComponents(['tsconfig.build.json']), ['scripts']);
});

test('a change to the secrets, or to the rule that encrypts them, selects the secrets check', () => {
  for (const file of ['environments/osaan-dev/secrets/secrets.enc.yaml', '.sops.yaml']) {
    assert.deepEqual(selectComponents([file]), ['scripts'], file);
  }
  const scripts = COMPONENTS.find((c) => c.name === 'scripts');
  assert.ok(scripts.steps.some((s) => s.args?.includes('scripts/check-secrets.mjs')));
});
