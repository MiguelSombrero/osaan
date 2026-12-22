#!/usr/bin/env node
// `make preview`: this checkout's stack on localhost, for the PO to look at a built
// page: osaan-ui with the deployed services, or `make preview APP=osaan-admin-ui` with
// skill-catalog-service alone. `make preview-stop` removes it. BUILT=true serves the UI's
// production build instead of its dev server, as CI's browser tests do.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { DEPLOYED_SERVICE_APPS, appNamed } from './apps.mjs';
import { isMainScript } from './lib/main-script.mjs';
import { acquire, processStart as startedAt } from './locks.mjs';
import { needsNpmCi } from './verify.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Not `make up`'s project, so `down -v` never takes its volumes.
export const PREVIEW_PROJECT = 'osaan-preview';
// Outside the checkout: the ports allow one preview per machine, and any checkout stops it.
const STATE_DIR = join(homedir(), '.osaan', 'preview');
const WAIT_MS = 5 * 60_000;
const STOP_GRACE_MS = 30_000;

// Each service's application-local.yaml: its port and management port.
const SERVICE_PORTS = {
  'employee-service': [8091, 4004],
  'skill-catalog-service': [8092, 4002],
  'competence-profile-service': [8093, 4001],
  'competence-matching-service': [8094, 4003],
  'project-service': [8095, 4005],
};

const composeArgs = (root, ...args) => ['compose', '-p', PREVIEW_PROJECT, '-f', join(root, 'docker-compose.yaml'), ...args];

function connects(port, host) {
  return new Promise((resolve) => {
    const socket = connect({ port, host });
    const answer = (taken) => {
      socket.destroy();
      resolve(taken);
    };
    socket.setTimeout(1000, () => answer(false));
    socket.once('connect', () => answer(true));
    socket.once('error', () => answer(false));
  });
}

async function takenPorts(ports) {
  const taken = await Promise.all(
    ports.map(async (p) => ((await connects(p.port, '127.0.0.1')) || (await connects(p.port, '::1')) ? p : null)),
  );
  return taken.filter(Boolean);
}

function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
    return true;
  } catch {
    return false;
  }
}

// Each process leads a group of its own. A group whose leader has gone is still
// ours: its pid is not given out again while the group has members.
function ownsGroup({ pid, startedAt: recorded }) {
  const now = startedAt(pid);
  return (now === null || now === recorded) && signalGroup(pid, 0);
}

const stateFile = (stateDir) => join(stateDir, 'state.json');
const readState = (stateDir) => (existsSync(stateFile(stateDir)) ? JSON.parse(readFileSync(stateFile(stateDir), 'utf8')) : null);
const writeState = (stateDir, state, flag = 'w') => writeFileSync(stateFile(stateDir), JSON.stringify(state, null, 2), { flag });
const recorded = ({ root }) => new Error(`a preview of ${root} is already recorded; run \`make preview-stop\` first`);

function run(cmd, args, { cwd, capture = false } = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (data) => (stdout += data));
    child.stderr?.on('data', (data) => (stderr += data));
    child.on('error', (err) => resolve({ status: 127, stdout, stderr: err.message }));
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

async function must(runner, cmd, args, options) {
  const result = await runner(cmd, args, options);
  if (result.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed (exit ${result.status}) ${result.stderr?.trim() ?? ''}`.trimEnd());
  }
  return result;
}

async function refuseContainers(runner, names) {
  if (names.length === 0) return;
  const { stdout } = await must(runner, 'docker', ['ps', '-a', '--format', '{{.Names}} {{.Label "com.docker.compose.project"}}'], {
    capture: true,
  });
  for (const line of stdout.split('\n')) {
    const [name, project = ''] = line.split(' ');
    if (!names.includes(name)) continue;
    const remove = project && project !== PREVIEW_PROJECT ? '`make down`' : `\`docker rm -f ${name}\``;
    throw new Error(`container ${name} already exists (Compose project "${project}"); remove it with ${remove}`);
  }
}

const logTail = (path) => readFileSync(path, 'utf8').trimEnd().split('\n').slice(-20).join('\n');

function launch({ name, cmd, args, cwd, env }, stateDir) {
  const logPath = join(stateDir, `${name}.log`);
  const log = openSync(logPath, 'w');
  const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, detached: true, stdio: ['ignore', log, log] });
  closeSync(log);
  const running = { name, logPath, exited: false };
  child.on('error', () => (running.exited = true));
  child.on('exit', () => (running.exited = true));
  child.unref();
  if (child.pid === undefined) throw new Error(`${name}: could not run ${cmd}`);
  return { running, record: { name, pid: child.pid, startedAt: startedAt(child.pid) } };
}

async function answers(url) {
  try {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(60_000) });
    await response.body?.cancel();
    return response.status < 400;
  } catch {
    return false;
  }
}

async function waitFor(name, ready, { timeoutMs, pollMs, signal, failed }) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    signal?.throwIfAborted();
    failed();
    if (await ready()) return;
    if (Date.now() > deadline) throw new Error(`${name} was not ready in ${Math.round(timeoutMs / 1000)} s`);
    await sleep(pollMs);
  }
}

export async function start({ plan, stateDir = STATE_DIR, run: runner = run, signal, log = () => {}, timeoutMs = WAIT_MS, pollMs = 2000 }) {
  const previous = readState(stateDir);
  if (previous) throw recorded(previous);
  const taken = await takenPorts(plan.ports);
  if (taken.length > 0) {
    throw new Error(taken.map((p) => `port ${p.port} (${p.what}) is taken`).join(', ') + '; stop what holds it and run again');
  }
  await refuseContainers(runner, plan.containers);
  // The build cleans target/, which a verification in this checkout may be using.
  const lock = acquire({ command: 'preview', maven: true, root: plan.root });
  try {
    const chains = await Promise.allSettled(
      plan.prepare.map(async (steps) => {
        for (const step of steps) {
          await must(runner, step.cmd, step.args, { cwd: step.cwd });
          signal?.throwIfAborted();
        }
      }),
    );
    // Every chain has ended by now, so none outlives the lock.
    const broken = chains.find(({ status }) => status === 'rejected');
    if (broken) throw broken.reason;
  } finally {
    lock.release();
  }

  mkdirSync(stateDir, { recursive: true });
  // Recorded before anything starts, so that a stop always finds what did.
  const state = { root: plan.root, processes: [] };
  try {
    writeState(stateDir, state, 'wx');
  } catch (err) {
    // Another start got here while this one was building.
    throw err.code === 'EEXIST' ? recorded(readState(stateDir)) : err;
  }
  const started = [];
  const failed = () => {
    const dead = started.find((p) => p.exited);
    if (dead) throw new Error(`${dead.name} exited while starting; the end of ${dead.logPath}:\n${logTail(dead.logPath)}`);
  };
  const waiting = { timeoutMs, pollMs, signal, failed };
  try {
    log('starting PostgreSQL, RabbitMQ, Keycloak, Valkey and Mailpit');
    await must(runner, 'docker', composeArgs(plan.root, 'up', '-d'));
    for (const wait of plan.waits) {
      const ready = wait.url
        ? () => answers(wait.url)
        : async () => (await runner('docker', composeArgs(plan.root, ...wait.compose), { capture: true })).status === 0;
      await waitFor(wait.name, ready, waiting);
    }
    const processes = plan.processes();
    for (const spec of processes) {
      signal?.throwIfAborted();
      const { running, record } = launch(spec, stateDir);
      started.push(running);
      state.processes.push(record);
      writeState(stateDir, state);
    }
    for (const { name, url } of processes) {
      if (!url) continue;
      log(`waiting for ${name}`);
      await waitFor(name, () => answers(url), waiting);
    }
    failed();
  } catch (err) {
    await stop({ stateDir, run: runner, log }).catch((cleanup) => log(`${cleanup.message}; run \`make preview-stop\``));
    throw err;
  }
}

// False when there was nothing to stop.
export async function stop({ stateDir = STATE_DIR, run: runner = run, log = () => {}, graceMs = STOP_GRACE_MS } = {}) {
  const state = readState(stateDir);
  if (!state) return false;
  const ours = state.processes.filter(ownsGroup);
  for (const { name, pid } of ours) {
    log(`stopping ${name}`);
    signalGroup(pid, 'SIGTERM');
  }
  const deadline = Date.now() + graceMs;
  while (ours.some(({ pid }) => signalGroup(pid, 0)) && Date.now() < deadline) await sleep(100);
  for (const { pid } of ours) signalGroup(pid, 'SIGKILL');

  log('removing the containers and volumes');
  const root = existsSync(join(state.root, 'docker-compose.yaml')) ? state.root : ROOT;
  // The record stays when this fails, so that a later stop retries.
  await must(runner, 'docker', composeArgs(root, 'down', '-v', '--remove-orphans'));
  rmSync(stateFile(stateDir));
  return true;
}

function jar(root, service) {
  const target = join(root, 'microservices', service, 'target');
  const name = readdirSync(target).find((file) => file.endsWith('.jar'));
  if (!name) throw new Error(`no jar in ${target}`);
  return join(target, name);
}

const mtime = (path) => (existsSync(path) ? statSync(path).mtimeMs : null);

const issuer = 'http://localhost:8080/realms/osaan';
const password = 'osaan_pass';
const PREVIEWABLE = ['osaan-ui', 'osaan-admin-ui'];

const serviceProcess = (root, { name, ports: [, management] }) => ({
  name,
  cmd: 'java',
  args: ['-jar', jar(root, name), '--spring.profiles.active=local', '--server.address=127.0.0.1', '--management.server.address=127.0.0.1'],
  cwd: root,
  env: { APP_AUTH_DISABLED: 'false', ISSUER_URI: issuer, POSTGRES_PASSWORD: password },
  url: `http://127.0.0.1:${management}/actuator/health`,
});

const mavenPackage = (root, services) => ({
  cmd: './mvnw',
  args: ['-B', '-q', '--no-transfer-progress', '-pl', services.map((s) => s.name).join(','), '-am', 'clean', 'package', '-DskipTests'],
  cwd: join(root, 'microservices'),
});

// An npm install for each directory whose node_modules is missing or older than its lockfile.
function npmCi(...dirs) {
  return dirs
    .filter((dir) => needsNpmCi({ ci: false, installedAt: mtime(join(dir, 'node_modules', '.package-lock.json')), lockfileAt: mtime(join(dir, 'package-lock.json')) }))
    .map((cwd) => ({ cmd: 'npm', args: ['ci', '--no-audit', '--no-fund'], cwd }));
}

function osaanUi(root, realm, built) {
  const uiDir = join(root, appNamed('osaan-ui').source);
  const services = DEPLOYED_SERVICE_APPS.map(({ name }) => ({ name, ports: SERVICE_PORTS[name] }));
  const next = join(uiDir, 'node_modules', '.bin', 'next');
  const standalone = join(uiDir, '.next', 'standalone');
  return {
    services,
    ports: [{ port: 3000, what: 'osaan-ui' }],
    prepare: [
      [mavenPackage(root, services)],
      [
        ...npmCi(uiDir),
        ...(built
          ? [
              { cmd: next, args: ['build'], cwd: uiDir },
              // The standalone server leaves these out, as the Dockerfile's copies show.
              { cmd: 'cp', args: ['-R', join(uiDir, 'public'), standalone], cwd: uiDir },
              { cmd: 'cp', args: ['-R', join(uiDir, '.next', 'static'), join(standalone, '.next')], cwd: uiDir },
            ]
          : []),
      ],
    ],
    address: 'http://localhost:3000',
    processes: () => [
      ...services.map((service) => serviceProcess(root, service)),
      {
        name: 'osaan-ui',
        ...(built
          ? { cmd: process.execPath, args: ['server.js'], cwd: standalone }
          : { cmd: next, args: ['dev', '-H', '127.0.0.1', '-p', '3000'], cwd: uiDir }),
        // Set here so that a .env.local in the checkout changes nothing.
        env: {
          ...(built ? { NODE_ENV: 'production', HOSTNAME: '127.0.0.1', PORT: '3000' } : {}),
          NEXT_TELEMETRY_DISABLED: '1',
          NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
          BETTER_AUTH_URL: 'http://localhost:3000',
          BETTER_AUTH_SECRET: randomBytes(32).toString('base64'),
          KEYCLOAK_ENABLED: 'true',
          KEYCLOAK_ISSUER: issuer,
          KEYCLOAK_BACKCHANNEL_URL: '',
          KEYCLOAK_CLIENT_ID: 'osaan-ui',
          KEYCLOAK_CLIENT_SECRET: realm.clients.find((c) => c.clientId === 'osaan-ui').secret,
          POSTGRESQL_HOST: 'localhost',
          POSTGRES_PORT: '5432',
          POSTGRES_DB: 'postgres',
          POSTGRES_USER: 'postgres',
          POSTGRES_PASSWORD: password,
          POSTGRES_SSL: 'false',
          REDIS_ENABLED: 'true',
          REDIS_HOST: 'localhost',
          REDIS_PORT: '6379',
          REDIS_USERNAME: '',
          REDIS_PASSWORD: '',
          SKILL_CATALOG_API_URL: 'http://127.0.0.1:8092',
          EMPLOYEE_API_URL: 'http://127.0.0.1:8091',
          COMPETENCE_PROFILE_API_URL: 'http://127.0.0.1:8093',
          COMPETENCE_MATCHING_API_URL: 'http://127.0.0.1:8094',
        },
        url: 'http://127.0.0.1:3000/',
      },
    ],
  };
}

// The admin backend takes port 3000, which osaan-ui's preview takes too: one preview runs at a time.
function osaanAdminUi(root, realm, built) {
  const frontendDir = join(root, appNamed('osaan-admin-ui').source);
  const backendDir = join(root, appNamed('osaan-admin-backend').source);
  const vite = join(frontendDir, 'node_modules', '.bin', 'vite');
  const services = [{ name: 'skill-catalog-service', ports: SERVICE_PORTS['skill-catalog-service'] }];
  return {
    services,
    ports: [
      { port: 3000, what: 'osaan-admin-ui backend' },
      { port: 5173, what: 'osaan-admin-ui' },
    ],
    prepare: [
      [mavenPackage(root, services)],
      [...npmCi(backendDir, frontendDir), ...(built ? [{ cmd: vite, args: ['build'], cwd: frontendDir }] : [])],
    ],
    address: 'http://localhost:5173',
    processes: () => [
      ...services.map((service) => serviceProcess(root, service)),
      {
        name: 'osaan-admin-backend',
        cmd: process.execPath,
        args: ['src/index.js'],
        cwd: backendDir,
        // Set here so that .env.development in the checkout changes nothing.
        env: {
          NODE_ENV: 'development',
          PORT: '3000',
          BASE_URL: 'http://localhost:3000',
          LOGIN_REDIRECT_URL: 'http://localhost:5173/skills',
          // On localhost the browser tests pass the default of 120 requests a minute.
          ADMIN_API_RATE_LIMIT: '1000',
          TARGET_API: 'http://127.0.0.1:8092',
          SESSION_SECRET: randomBytes(32).toString('base64'),
          KEYCLOAK_ENABLED: 'true',
          KEYCLOAK_ISSUER_BASE_URL: issuer,
          KEYCLOAK_BACKCHANNEL_URL: '',
          KEYCLOAK_CLIENT_ID: 'osaan-admin-ui',
          KEYCLOAK_CLIENT_SECRET: realm.clients.find((c) => c.clientId === 'osaan-admin-ui').secret,
          REDIS_ENABLED: 'true',
          REDIS_HOST: 'localhost',
          REDIS_PORT: '6379',
          REDIS_USERNAME: '',
          REDIS_PASSWORD: '',
        },
        url: 'http://127.0.0.1:3000/health',
      },
      {
        name: 'osaan-admin-ui',
        cmd: vite,
        // `vite preview` serves the build through the same proxy.
        args: [...(built ? ['preview'] : []), '--host', '127.0.0.1', '--port', '5173', '--strictPort'],
        cwd: frontendDir,
        // BACKEND_URL also stops Vite from opening a browser of its own.
        env: { BACKEND_URL: 'http://127.0.0.1:3000' },
        url: 'http://127.0.0.1:5173/',
      },
    ],
  };
}

export function previewPlan(root = ROOT, app = 'osaan-ui', { built = false } = {}) {
  if (!PREVIEWABLE.includes(app)) throw new Error(`cannot preview "${app}"; one of ${PREVIEWABLE.join(', ')}`);
  const compose = readFileSync(join(root, 'docker-compose.yaml'), 'utf8');
  const realm = JSON.parse(readFileSync(join(root, 'keycloak', 'realms', 'osaan-realm.json'), 'utf8'));
  const { services, ports, prepare, address, processes } = (app === 'osaan-ui' ? osaanUi : osaanAdminUi)(root, realm, built);

  return {
    root,
    address,
    ports: [
      ...ports,
      ...services.flatMap(({ name, ports: [port, management] }) => [
        { port, what: name },
        { port: management, what: `${name}'s management port` },
      ]),
      ...[...compose.matchAll(/"127\.0\.0\.1:(\d+):\d+"/g)].map((m) => ({ port: Number(m[1]), what: 'Compose' })),
    ],
    containers: [...compose.matchAll(/container_name: (\S+)/g)].map((m) => m[1]),
    // Chains of steps, run side by side.
    prepare,
    waits: [
      // Over TCP: the server that initialises a new database listens only on a socket.
      { name: 'PostgreSQL', compose: ['exec', '-T', 'osaan-db', 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'] },
      // Not with rabbitmq-diagnostics: run before the server, it creates the Erlang cookie as root and the server exits.
      { name: 'RabbitMQ', compose: ['exec', '-T', 'rabbitmq', 'bash', '-c', ': < /dev/tcp/127.0.0.1/5672'] },
      { name: 'Keycloak', url: issuer.replace('localhost', '127.0.0.1') },
    ],
    // After prepare, which builds the jars.
    processes,
  };
}

async function main(command, ...args) {
  const log = (message) => console.log(`preview: ${message}`);
  if (command === 'stop') {
    log((await stop({ log })) ? 'stopped' : 'nothing to stop');
    return 0;
  }
  if (command !== 'start') throw new Error('usage: node scripts/preview.mjs start [osaan-ui|osaan-admin-ui] [--built] | stop');
  const app = args.find((arg) => arg !== '--built');
  const interrupt = new AbortController();
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(name, () => interrupt.abort(new Error(`interrupted by ${name}`)));
  const plan = previewPlan(ROOT, app, { built: args.includes('--built') });
  await start({ plan, signal: interrupt.signal, log });
  log(`ready at ${plan.address}, sign in with a seeded account (README, Test data)`);
  log(`logs in ${STATE_DIR}; stop it with \`make preview-stop\``);
  return 0;
}

if (isMainScript(import.meta.url)) {
  main(...process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(`preview: ${err.message}`);
      process.exit(1);
    },
  );
}
