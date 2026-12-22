import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { PREVIEW_PROJECT, previewPlan, start, stop } from './preview.mjs';

const node = (name, script, ...args) => ({ name, cmd: process.execPath, args: ['-e', script, ...args] });
const IDLE = 'setInterval(() => {}, 1000)';
// Starts a child of its own, as `next dev` does, and writes its pid to argv[1].
const PARENT = `
  const child = require('node:child_process').spawn(process.execPath, ['-e', '${IDLE}']);
  require('node:fs').writeFileSync(process.argv[1], String(child.pid));
  ${IDLE}`;
// Fails once the file named by argv[1] is written, so that its neighbour has a child to leave behind.
const FAILING = `
  const fs = require('node:fs');
  setInterval(() => {
    if (fs.existsSync(process.argv[1]) && fs.statSync(process.argv[1]).size > 0) {
      console.error('no such table');
      process.exit(1);
    }
  }, 10);`;

function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), 'preview-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Stands in for docker, Maven and npm.
function commands(answers = {}) {
  const calls = [];
  const run = async (cmd, args) => {
    calls.push([cmd, ...args].join(' '));
    return { status: 0, stdout: '', ...answers[args[0]] };
  };
  return { calls, run };
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function until(condition) {
  for (let i = 0; i < 200 && !condition(); i++) await sleep(25);
  assert.ok(condition(), 'timed out');
}

function listening(t, port = 0) {
  return new Promise((resolve) => {
    const server = createServer().listen(port, '127.0.0.1', () => resolve(server.address().port));
    // A port held already is as taken as one this test holds.
    server.on('error', () => resolve(port));
    t.after(() => server.close());
  });
}

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');

const plan = (dir, overrides) => ({
  root: dir,
  ports: [],
  containers: [],
  prepare: [],
  waits: [],
  processes: () => [],
  ...overrides,
});

test('a taken port is refused and named before anything is run', async (t) => {
  const dir = sandbox(t);
  const port = await listening(t);
  const { calls, run } = commands();
  await assert.rejects(
    start({ plan: plan(dir, { ports: [{ port, what: 'osaan-ui' }], prepare: [[{ cmd: 'mvnw', args: [] }]] }), stateDir: dir, run }),
    new RegExp(`port ${port} \\(osaan-ui\\) is taken`),
  );
  assert.deepEqual(calls, []);
  assert.equal(await stop({ stateDir: dir, run }), false);
});

test('a container another Compose project holds the name of is refused', async (t) => {
  const dir = sandbox(t);
  const { run } = commands({ ps: { stdout: 'osaan-db osaan\nother elsewhere\n' } });
  await assert.rejects(
    start({ plan: plan(dir, { containers: ['osaan-db'] }), stateDir: dir, run }),
    /container osaan-db already exists \(Compose project "osaan"\)/,
  );
});

test('stop ends what the start began, its children and volumes included, and nothing else', async (t) => {
  const dir = sandbox(t);
  const pidFile = join(dir, 'child.pid');
  const bystander = spawn(process.execPath, ['-e', IDLE], { detached: true, stdio: 'ignore' });
  t.after(() => bystander.kill('SIGKILL'));
  const { calls, run } = commands();

  await start({
    plan: plan(dir, { processes: () => [node('ui', PARENT, pidFile)] }),
    stateDir: dir,
    run,
  });
  await until(() => existsSync(pidFile) && readFileSync(pidFile, 'utf8') !== '');
  const child = Number(readFileSync(pidFile, 'utf8'));
  assert.ok(alive(child));

  assert.equal(await stop({ stateDir: dir, run }), true);
  await until(() => !alive(child));
  assert.ok(alive(bystander.pid));
  const down = calls.at(-1);
  assert.match(down, new RegExp(`^docker compose -p ${PREVIEW_PROJECT} .* down -v`));
  // Nothing recorded, nothing to remove.
  assert.equal(await stop({ stateDir: dir, run }), false);
  assert.equal(calls.at(-1), down);
});

test('stop leaves alone a process that has since taken a recorded pid', async (t) => {
  const dir = sandbox(t);
  const reused = spawn(process.execPath, ['-e', IDLE], { detached: true, stdio: 'ignore' });
  t.after(() => reused.kill('SIGKILL'));
  writeFileSync(
    join(dir, 'state.json'),
    JSON.stringify({ root: dir, processes: [{ name: 'ui', pid: reused.pid, startedAt: 'an earlier boot' }] }),
  );
  await stop({ stateDir: dir, run: commands().run });
  assert.ok(alive(reused.pid));
});

test('a process that dies while starting stops the rest and removes what was started', async (t) => {
  const dir = sandbox(t);
  const pidFile = join(dir, 'child.pid');
  const { calls, run } = commands();
  await assert.rejects(
    start({
      plan: plan(dir, {
        processes: () => [node('healthy', PARENT, pidFile), { ...node('broken', FAILING, pidFile), url: 'http://127.0.0.1:1/' }],
      }),
      stateDir: dir,
      run,
      pollMs: 25,
    }),
    /broken exited while starting[\s\S]*no such table/,
  );
  assert.match(calls.at(-1), / down -v/);
  await until(() => !alive(Number(readFileSync(pidFile, 'utf8'))));
  assert.equal(existsSync(join(dir, 'state.json')), false);
});

test('a preview recorded while this one was building is neither overwritten nor torn down', async (t) => {
  const dir = sandbox(t);
  const other = JSON.stringify({ root: '/elsewhere', processes: [] });
  const calls = [];
  const run = async (cmd, args) => {
    calls.push([cmd, ...args].join(' '));
    writeFileSync(join(dir, 'state.json'), other);
    return { status: 0, stdout: '' };
  };
  await assert.rejects(
    start({ plan: plan(dir, { prepare: [[{ cmd: 'mvnw', args: [] }]] }), stateDir: dir, run }),
    /a preview of \/elsewhere is already recorded/,
  );
  assert.deepEqual(calls, ['mvnw']);
  assert.equal(readFileSync(join(dir, 'state.json'), 'utf8'), other);
});

test('a failed build stops the start only after the build beside it has ended', async (t) => {
  const dir = sandbox(t);
  let ended = false;
  const run = async (cmd) => {
    if (cmd === 'mvnw') return { status: 1, stdout: '', stderr: 'no jar' };
    await sleep(50);
    ended = true;
    return { status: 0, stdout: '' };
  };
  await assert.rejects(
    start({ plan: plan(dir, { prepare: [[{ cmd: 'mvnw', args: [] }], [{ cmd: 'npm', args: [] }]] }), stateDir: dir, run }),
    /mvnw.*no jar/,
  );
  assert.ok(ended);
  assert.equal(existsSync(join(dir, 'state.json')), false);
});

test('the admin preview refuses a taken Vite port, names it and runs nothing', async (t) => {
  const { calls, run } = commands();
  const admin = previewPlan(ROOT, 'osaan-admin-ui');
  const vite = await listening(t, 5173);
  await assert.rejects(start({ plan: admin, stateDir: sandbox(t), run }), new RegExp(`port ${vite} \\(osaan-admin-ui\\) is taken`));
  assert.deepEqual(calls, []);
});

test('an app the preview does not serve is refused', () => {
  assert.throws(() => previewPlan(ROOT, 'employee-service'), /osaan-ui, osaan-admin-ui/);
});
