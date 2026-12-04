import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { checkClientAddress, MESH_EXPECTED, OUTSIDE_EXPECTED, PROBE } from './check-client-address.mjs';

// What the User UI does with the header, as the cluster would show it: a
// limit of three per client, the client being the made-up value inside the
// mesh and one address outside it.
function limiter({ believesMadeUpValues }) {
  const counts = new Map();
  return async (place, values) =>
    values.map((value) => {
      const client = place === 'outside' && !believesMadeUpValues ? 'the Mac' : value;
      counts.set(client, (counts.get(client) ?? 0) + 1);
      return counts.get(client) > 3 ? 429 : 200;
    });
}

const run = (probe) => checkClientAddress({ probe, wait: async () => {} });

test('passes when a made-up value is ignored outside the mesh and counted inside it', async () => {
  const result = await run(limiter({ believesMadeUpValues: false }));

  assert.equal(result.ok, true);
  assert.deepEqual(result.outside, OUTSIDE_EXPECTED);
  assert.deepEqual(result.mesh, MESH_EXPECTED);
});

test('fails when a client outside the mesh can pick its own address', async () => {
  const result = await run(limiter({ believesMadeUpValues: true }));

  assert.equal(result.ok, false);
  assert.match(result.problems.join(), /outside the mesh/);
});

test('fails when every client shares one limit, as when the header is not read', async () => {
  const shared = limiter({ believesMadeUpValues: false });
  const result = await run((_place, values) => shared('outside', values));

  assert.equal(result.ok, false);
  assert.match(result.problems.join(), /inside the mesh/);
});

test('fails, and does not pass, when the gateway does not answer', async () => {
  const result = await run(async (_place, values) => values.map(() => 503));

  assert.equal(result.ok, false);
  assert.equal(result.problems.length, 2);
});

// The probe runs inside a pod, where it cannot be debugged cheaply: run it
// here against a server that answers 429 from the third request on.
test('the probe posts a sign-in start with each value as X-Forwarded-For and prints the statuses', async () => {
  const seen = [];
  const server = createServer((request, response) => {
    seen.push({ method: request.method, url: request.url, forwarded: request.headers['x-forwarded-for'] });
    response.statusCode = seen.length > 2 ? 429 : 200;
    response.end('{}');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}`;
    const { stdout } = await promisify(execFile)(process.execPath, [
      '--input-type=module',
      '-e',
      PROBE,
      JSON.stringify([url, '203.0.113.1', '203.0.113.2', '203.0.113.3']),
    ]);
    assert.deepEqual(JSON.parse(stdout.trim().split('\n').at(-1)), [200, 200, 429]);
    assert.deepEqual(
      seen.map((r) => [r.method, r.url, r.forwarded]),
      ['203.0.113.1', '203.0.113.2', '203.0.113.3'].map((v) => ['POST', '/api/auth/sign-in/oauth2', v]),
    );
  } finally {
    server.close();
  }
});
