import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

// The 401 and 503 both backends-for-frontends answer; the User UI's tests read
// the same file
const AUTH_PROBLEMS = JSON.parse(
  readFileSync(new URL('../../../auth-problems.json', import.meta.url), 'utf8')
);

// Asserts a sign-in failure as the shared contract has it
export async function assertAuthProblem(res, status, instance) {
  assert.equal(res.status, status);
  assert.match(res.headers.get('content-type'), /^application\/problem\+json/);
  assert.equal(res.headers.get('retry-after'), status === 503 ? '5' : null);
  const problem = await res.json();
  assert.deepEqual(
    { type: problem.type, title: problem.title, status: problem.status },
    { ...AUTH_PROBLEMS[status], status }
  );
  assert.equal(problem.instance, instance);
}

// Starts an HTTP server on a free port and returns its base URL.
export function listen(server) {
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve(`http://127.0.0.1:${port}`);
    });
  });
}

// A stand-in for skill-catalog-service that records every request it gets
// and answers with whatever the test sets in `reply`.
export async function fakeUpstream() {
  const upstream = {
    requests: [],
    reply: { status: 200, body: {} },
  };
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', chunk => (raw += chunk));
    req.on('end', () => {
      upstream.requests.push({
        method: req.method,
        url: req.url,
        headers: req.headers,
        body: raw ? JSON.parse(raw) : undefined,
        raw,
      });
      const { status, body, headers } = upstream.reply;
      res.writeHead(
        status,
        body === undefined ? headers : { 'Content-Type': 'application/json', ...headers }
      );
      res.end(body === undefined ? undefined : JSON.stringify(body));
    });
  });
  upstream.url = await listen(server);
  upstream.close = () => new Promise(resolve => server.close(resolve));
  return upstream;
}

// Imports the Express app with TARGET_API set and, unless `env` says
// otherwise, auth and Redis off: the way the backend runs in development.
// env.js reads the environment once, on import, so one app per test file.
export async function loadApp(targetApi, env = {}) {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    KEYCLOAK_ENABLED: 'false',
    REDIS_ENABLED: 'false',
    TARGET_API: targetApi,
    ...env,
  });
  const { app } = await import('../src/server.js');
  const server = createServer(app);
  const url = await listen(server);
  return { url, close: () => new Promise(resolve => server.close(resolve)) };
}
