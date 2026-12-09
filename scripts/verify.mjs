#!/usr/bin/env node
// The one gate: tests, lint, type-check and build for every component, or for
// the ones a diff touches. CI runs the same command on every pull request.
//
// Usage:
//   node scripts/verify.mjs                      every component
//   node scripts/verify.mjs --only a,b           the named components
//   node scripts/verify.mjs --changed origin/dev what differs from a base,
//                                                uncommitted changes included
//   add --list to print the selected names as JSON instead of running them
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAVEN_SHARED_PATHS, REGISTRY_FILE, SERVICE_APPS, appNamed } from './apps.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const TSCONFIG_FILE = /(?:^|\/)tsconfig(?:[.-][^/]+)?\.json$/i;

const run = (cmd, ...args) => ({ cmd, args });
const npmCi = { kind: 'npm-ci' };
const VALKEY_ACL = 'argocd/apps/valkey-app.yaml';
// The sign-in failures both UI backends' tests hold them to
const AUTH_PROBLEMS = 'ui/auth-problems.json';
const vitest = run('npx', '--no-install', 'vitest', 'run');

// A service's configuration test loads its environment values, so a change to
// them verifies the service too.
const mavenModule = (name, ...readByTests) => ({
  name,
  dir: 'microservices',
  paths: [`microservices/${name}/`, `environments/osaan-dev/values/${name}.yaml`, ...MAVEN_SHARED_PATHS, ...readByTests],
  steps: [run('./mvnw', '-B', '--no-transfer-progress', '-pl', name, '-am', 'clean', 'verify')],
});

export const COMPONENTS = [
  {
    name: 'scripts',
    dir: '.',
    // Selected by every change, so it has no paths: its tests read files all over
    // the repository, and a list of them goes stale (see selectComponents).
    paths: [],
    steps: [
      // The one dependency of the scripts themselves, for check-secrets
      { ...npmCi, dir: 'scripts' },
      run('node', '--test', 'scripts/*.test.mjs', 'scripts/hooks/*.test.mjs'),
      run('node', 'scripts/check-tasks.mjs'),
      run('node', 'scripts/check-markdown-links.mjs'),
      run('node', 'scripts/check-architecture-doc.mjs'),
      run('node', 'scripts/check-compose-versions.mjs'),
      run('node', 'scripts/check-gitops-layout.mjs'),
      run('node', 'scripts/check-secrets.mjs'),
      // Renders every Application, downloading remote charts on a cold cache.
      run('node', 'scripts/memory-budget.mjs'),
    ],
  },
  // LocalUserFilterTest compares the seeded user with the Compose realm.
  mavenModule('osaan-core', 'keycloak/realms/'),
  // The cache test runs under the Valkey ACL that k3d declares, as the UI
  // backends' session tests below do.
  ...SERVICE_APPS.map((app) => mavenModule(app.name, ...(app.name === 'skill-catalog-service' ? [VALKEY_ACL] : []))),
  {
    name: 'admin-backend',
    dir: appNamed('osaan-admin-backend').source,
    // The sign-in test compares .env.development with the Compose realm.
    paths: [`${appNamed('osaan-admin-backend').source}/`, 'ui/osaan-admin-ui/package.json', 'keycloak/realms/', VALKEY_ACL, AUTH_PROBLEMS],
    steps: [npmCi, run('npm', 'run', 'lint'), run('npm', 'test')],
  },
  {
    name: 'admin-frontend',
    dir: appNamed('osaan-admin-ui').source,
    paths: [`${appNamed('osaan-admin-ui').source}/`, 'microservices/skill-catalog-service/openapi/', 'ui/osaan-admin-ui/package.json'],
    steps: [
      npmCi,
      { kind: 'generated-unchanged', generate: run('npm', 'run', 'generate:client'), path: 'src/api/generated' },
      run('npm', 'run', 'type-check'),
      run('npm', 'run', 'lint'),
      vitest,
      run('npm', 'run', 'build'),
    ],
  },
  {
    name: 'osaan-ui',
    dir: appNamed('osaan-ui').source,
    // The specs orval.config.ts generates from; the admin skill spec and the employee spec are not read.
    paths: [
      `${appNamed('osaan-ui').source}/`,
      'microservices/skill-catalog-service/openapi/public.json',
      'microservices/competence-profile-service/openapi/',
      'microservices/competence-matching-service/openapi/',
      VALKEY_ACL,
      AUTH_PROBLEMS,
    ],
    steps: [
      npmCi,
      { kind: 'generated-unchanged', generate: run('npm', 'run', 'generate:client'), path: 'src/api/generated' },
      run('npm', 'run', 'type-check'),
      run('npm', 'run', 'lint'),
      vitest,
      run('npm', 'run', 'build'),
    ],
  },
  {
    name: 'e2e',
    dir: 'e2e',
    paths: ['e2e/'],
    steps: [
      npmCi,
      run('npm', 'run', 'type-check'),
      run('npx', '--no-install', 'playwright', 'test', '--list'),
      run('npx', '--no-install', 'playwright', 'test', '--list', '--config', 'playwright.smoke.config.ts'),
      run('npx', '--no-install', 'playwright', 'test', '--list', '--config', 'playwright.admin.config.ts'),
    ],
  },
];

// A change to any of these can change what every component's check means.
const GATE_FILES = ['Makefile', '.node-version', 'scripts/verify.mjs', 'scripts/apps.mjs', REGISTRY_FILE];
const GATE_DIRS = ['.github/workflows/'];

const NAMES = COMPONENTS.map((c) => c.name);

export function selectComponents(changedFiles) {
  if (changedFiles.some((f) => GATE_FILES.includes(f) || GATE_DIRS.some((d) => f.startsWith(d)))) return NAMES;
  if (changedFiles.length === 0) return [];
  // The scripts component's tests read the realm, the smoke test, the Dockerfiles,
  // the Helm values and more, and its checks scan the whole repository. A list of
  // those files went stale and let a breaking change pass, so it runs every time.
  return COMPONENTS.filter((c) => c.name === 'scripts' || changedFiles.some((f) => c.paths.some((p) => f === p || f.startsWith(p)))).map((c) => c.name);
}

export function parseArgs(argv) {
  const options = { only: null, changed: null, list: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--list') {
      options.list = true;
    } else if (arg === '--only' || arg === '--changed') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error(`${arg} needs a value`);
      if (arg === '--changed') {
        options.changed = value;
      } else {
        options.only = value.split(',').filter(Boolean);
        for (const name of options.only) {
          if (!NAMES.includes(name)) throw new Error(`unknown component "${name}"; known: ${NAMES.join(', ')}`);
        }
      }
    } else {
      throw new Error(`unknown argument "${arg}"`);
    }
  }
  return options;
}

// Locally, reinstall only when node_modules is missing or older than the
// lockfile; CI always starts clean.
export function needsNpmCi({ ci, installedAt, lockfileAt }) {
  return ci || installedAt === null || lockfileAt > installedAt;
}

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
}

export function changedFiles(base) {
  return [
    ...new Set([
      ...git('diff', '--name-only', `${base}...HEAD`),
      ...git('diff', '--name-only', 'HEAD'),
      ...git('ls-files', '--others', '--exclude-standard'),
    ]),
  ];
}

// A base the clone does not have (the all-zero id of a first push, a history
// rewritten away) cannot be diffed; the safe plan is every component.
export function baseExists(base) {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `${base}^{commit}`], { cwd: ROOT, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function mtime(path) {
  return existsSync(path) ? statSync(path).mtimeMs : null;
}

function exec({ cmd, args, cwd }) {
  console.log(`\n$ (cd ${cwd} && ${[cmd, ...args].join(' ')})`);
  const result = spawnSync(cmd, args, { cwd: join(ROOT, cwd), stdio: 'inherit' });
  return result.status === 0;
}

function runStep(step, component) {
  const cwd = step.dir ?? component.dir;
  if (step.kind === 'npm-ci') {
    const dir = join(ROOT, cwd);
    const install = {
      ci: Boolean(process.env.CI),
      installedAt: mtime(join(dir, 'node_modules', '.package-lock.json')),
      lockfileAt: mtime(join(dir, 'package-lock.json')),
    };
    if (!needsNpmCi(install)) return true;
    return exec({ cmd: 'npm', args: ['ci', '--no-audit', '--no-fund'], cwd });
  }
  if (step.kind === 'generated-unchanged') {
    const generated = join(cwd, step.path);
    const advice =
      'Never edit generated code by hand: change the OpenAPI spec, regenerate (npm run generate:client), and commit the result.';
    // Regenerating would overwrite uncommitted edits, so refuse rather than erase them.
    const uncommitted = git('status', '--porcelain', '--', generated);
    if (uncommitted.length > 0) {
      console.error(`\n${generated} has uncommitted changes:\n${uncommitted.join('\n')}\n${advice}`);
      return false;
    }
    if (!exec({ ...step.generate, cwd })) return false;
    const drift = git('status', '--porcelain', '--', generated);
    if (drift.length === 0) return true;
    console.error(`\n${generated} differs from what the generator produces:\n${drift.join('\n')}\n${advice}`);
    return false;
  }
  return exec({ ...step, cwd });
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.changed && !baseExists(options.changed)) {
    console.error(`verify: ${options.changed} is not a commit here; planning every component`);
    options.changed = null;
  }
  const names = options.only ?? (options.changed ? selectComponents(changedFiles(options.changed)) : NAMES);
  if (options.list) {
    console.log(JSON.stringify(names));
    return 0;
  }
  if (names.length === 0) {
    console.log('verify: nothing to check for these changes.');
    return 0;
  }
  const results = [];
  for (const component of COMPONENTS.filter((c) => names.includes(c.name))) {
    const started = Date.now();
    console.log(`\n=== verify ${component.name}`);
    const ok = component.steps.every((step) => runStep(step, component));
    results.push({ name: component.name, ok, seconds: Math.round((Date.now() - started) / 1000) });
    if (!ok) break;
  }
  console.log('\n=== verify summary');
  for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.name} (${r.seconds}s)`);
  const skipped = names.filter((n) => !results.some((r) => r.name === n));
  if (skipped.length > 0) console.log(`not run after the failure: ${skipped.join(', ')}`);
  return results.every((r) => r.ok) ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exit(main());
  } catch (err) {
    console.error(`verify: ${err.message}`);
    process.exit(2);
  }
}
