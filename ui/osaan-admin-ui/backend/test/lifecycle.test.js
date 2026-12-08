import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { listen } from './helpers.js';

function startBackend(t, env) {
  const child = spawn(process.execPath, ['src/index.js'], {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'production',
      KEYCLOAK_ENABLED: 'false',
      REDIS_ENABLED: 'false',
      OTEL_SDK_DISABLED: 'true',
      ...env,
    },
  });
  const exited = once(child, 'close');
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exited;
  });

  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', chunk => {
      output += chunk;
    });
  }
  return { child, exited, output: () => output };
}

test('production refuses to start without a session secret', { timeout: 5000 }, async t => {
  const backend = startBackend(t, { PORT: '0' });
  const [code] = await backend.exited;

  assert.equal(code, 1);
  assert.match(backend.output(), /SESSION_SECRET/);
});

test('SIGTERM drains an in-flight request and exits normally', { timeout: 5000 }, async t => {
  const reached = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const upstream = createServer(async (_req, res) => {
    reached.resolve();
    await finish.promise;
    res.end('completed');
  });
  const targetApi = await listen(upstream);
  t.after(() => {
    finish.resolve();
    upstream.closeAllConnections();
    return new Promise(resolve => upstream.close(resolve));
  });

  const socket = createServer();
  const port = new URL(await listen(socket)).port;
  await new Promise(resolve => socket.close(resolve));

  const backend = startBackend(t, {
    PORT: port,
    TARGET_API: targetApi,
    SESSION_SECRET: 'test-secret',
  });
  await Promise.race([
    new Promise(resolve => {
      backend.child.stdout.on('data', () => {
        if (backend.output().includes('Server listening')) resolve();
      });
    }),
    backend.exited.then(() => assert.fail(backend.output())),
  ]);

  const request = fetch('http://127.0.0.1:' + port + '/api/v1/skills');
  try {
    await Promise.race([
      reached.promise,
      request.then(() => assert.fail('upstream was not called')),
    ]);
    backend.child.kill('SIGTERM');
  } finally {
    finish.resolve();
  }

  assert.equal(await (await request).text(), 'completed');
  const answered = performance.now();
  assert.deepEqual(await backend.exited, [0, null], backend.output());
  assert.ok(performance.now() - answered < 2000, 'waited for the client to close its connection');
});
