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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const TSCONFIG_FILE = /(?:^|\/)tsconfig(?:[.-][^/]+)?\.json$/i;
export const MAVEN_SHARED_PATHS = [
  'microservices/osaan-core/',
  'microservices/pom.xml',
  'microservices/mvnw',
  'microservices/mvnw.cmd',
  'microservices/.mvn/',
];

const run = (cmd, ...args) => ({ cmd, args });
const npmCi = { kind: 'npm-ci' };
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
    paths: [
      'scripts/',
      'docs/',
      'CLAUDE.md',
      '.claude/',
      'AGENTS.md',
      '.agents/',
      'renovate.json',
      // What service-images.test.mjs reads, besides .github/workflows/.
      'charts/osaan-microservice/',
      // What deployment-rollout.test.mjs renders, with the chart above.
      'charts/osaan-ui/',
      // What ui-images.test.mjs reads.
      'ui/osaan-ui/Dockerfile',
      'ui/osaan-admin-ui/backend/Dockerfile',
      'ui/osaan-admin-ui/frontend/Dockerfile',
      // What the TypeScript pin checks read.
      'ui/osaan-ui/package.json',
      'ui/osaan-admin-ui/frontend/package.json',
      'e2e/package.json',
      // What the Playwright workflow and test-listing checks read.
      'e2e/package-lock.json',
      'e2e/playwright',
      // What check-compose-versions reads.
      'docker-compose.yaml',
      'setup-cluster.sh',
      // What the environment and ArgoCD tests read, and the layout check scans.
      'environments/',
      'argocd/',
      '.sops.yaml',
    ],
    steps: [
      run('node', '--test', 'scripts/*.test.mjs'),
      run('node', 'scripts/check-tasks.mjs'),
      run('node', 'scripts/check-markdown-links.mjs'),
      run('node', 'scripts/check-compose-versions.mjs'),
      run('node', 'scripts/check-gitops-layout.mjs'),
      run('node', 'scripts/check-secrets.mjs'),
      // Renders every Application, downloading remote charts on a cold cache.
      run('node', 'scripts/memory-budget.mjs'),
    ],
  },
  // LocalUserFilterTest compares the seeded user with the Compose realm.
  mavenModule('osaan-core', 'keycloak/realms/'),
  mavenModule('employee-service'),
  mavenModule('skill-catalog-service'),
  mavenModule('competence-profile-service'),
  mavenModule('competence-matching-service'),
  {
    name: 'admin-backend',
    dir: 'ui/osaan-admin-ui/backend',
    // The sign-in test compares .env.development with the Compose realm.
    paths: ['ui/osaan-admin-ui/backend/', 'ui/osaan-admin-ui/package.json', 'keycloak/realms/'],
    steps: [npmCi, run('npm', 'run', 'lint'), run('npm', 'test')],
  },
  {
    name: 'admin-frontend',
    dir: 'ui/osaan-admin-ui/frontend',
    paths: ['ui/osaan-admin-ui/frontend/', 'microservices/skill-catalog-service/openapi/', 'ui/osaan-admin-ui/package.json'],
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
    dir: 'ui/osaan-ui',
    // The specs orval.config.ts generates from; the admin skill spec and the employee spec are not read.
    paths: [
      'ui/osaan-ui/',
      'microservices/skill-catalog-service/openapi/public.json',
      'microservices/competence-profile-service/openapi/',
      'microservices/competence-matching-service/openapi/',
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
const GATE_FILES = ['Makefile', '.node-version', 'scripts/verify.mjs'];
const GATE_DIRS = ['.github/workflows/'];

const NAMES = COMPONENTS.map((c) => c.name);

export function selectComponents(changedFiles) {
  if (changedFiles.some((f) => GATE_FILES.includes(f) || GATE_DIRS.some((d) => f.startsWith(d)))) return NAMES;
  // Markdown, tsconfigs and service Dockerfiles are checked wherever they are.
  const checkedByScripts = (f) => /\.md$/i.test(f) || TSCONFIG_FILE.test(f) || /^microservices\/(.*\/)?Dockerfile[^/]*$/.test(f);
  return COMPONENTS.filter((c) => changedFiles.some((f) =>
    (c.name === 'scripts' && checkedByScripts(f)) || c.paths.some((p) => f === p || f.startsWith(p)),
  )).map((c) => c.name);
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
  const cwd = component.dir;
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
