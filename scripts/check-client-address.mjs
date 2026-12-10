#!/usr/bin/env node
// Docker's NAT gives every request from the Mac one address, so the check sends
// made-up X-Forwarded-For values. From outside the mesh they must be ignored
// (one client); from a pod, inside AUTH_TRUSTED_PROXIES, each value is a client.
import { spawnSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const CONTEXT = 'k3d-osaan-dev';
const NAMESPACE = 'osaan-dev';
const DEPLOYMENT = 'osaan-ui-dep';
const URL_ = 'https://osaan.dev.test';
const WINDOW_MS = 10_000;

// Runs under node, in a pod or on the host.
export const PROBE = `
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const [url, ...values] = JSON.parse(process.argv[1]);
const statuses = [];
for (const value of values) {
  const response = await fetch(url + '/api/auth/sign-in/social', {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/json', origin: url, 'x-forwarded-for': value },
    body: JSON.stringify({ provider: 'keycloak', callbackURL: '/' }),
  });
  await response.arrayBuffer();
  statuses.push(response.status);
}
console.log(JSON.stringify(statuses));
`;

const address = () => `203.0.113.${randomInt(1, 255)}`;
const distinct = (n) => {
  const found = new Set();
  while (found.size < n) found.add(address());
  return [...found];
};

// What each place must see; 200 is a sign-in started, 429 the limit.
export const OUTSIDE_EXPECTED = [200, 200, 200, 429];
export const MESH_EXPECTED = [200, 200, 200, 429, 200];

// `wait` outlasts Better Auth's window, so earlier requests do not count.
export async function checkClientAddress({ probe, wait = () => sleep(WINDOW_MS + 500) }) {
  const problems = [];
  await wait();
  const made = distinct(4);
  const outside = await probe('outside', made);
  if (JSON.stringify(outside) !== JSON.stringify(OUTSIDE_EXPECTED)) {
    problems.push(
      `outside the mesh, four requests with four made-up X-Forwarded-For values answered ${JSON.stringify(outside)}, ` +
        `expected ${JSON.stringify(OUTSIDE_EXPECTED)}: the User UI counts them as one client only if it ignores the value`,
    );
  }
  const [first, second] = distinct(2);
  const mesh = await probe('mesh', [first, first, first, first, second]);
  if (JSON.stringify(mesh) !== JSON.stringify(MESH_EXPECTED)) {
    problems.push(
      `inside the mesh, requests for one address four times and then another answered ${JSON.stringify(mesh)}, ` +
        `expected ${JSON.stringify(MESH_EXPECTED)}: each client address has its own limit`,
    );
  }
  return { ok: problems.length === 0, problems, outside, mesh };
}

function runProbe(command, args, env) {
  const result = spawnSync(command, args, { encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 1024 * 1024 });
  if (result.error) throw new Error(`${command}: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${command} exited with ${result.status}: ${result.stderr.trim()}`);
  const line = result.stdout.trim().split('\n').at(-1);
  return JSON.parse(line);
}

export function clusterProbe(place, values) {
  const input = JSON.stringify([URL_, ...values]);
  if (place === 'outside') {
    return runProbe(process.execPath, ['--input-type=module', '-e', PROBE, input], { NODE_NO_WARNINGS: '1' });
  }
  return runProbe(
    'kubectl',
    ['--context', CONTEXT, '-n', NAMESPACE, 'exec', `deploy/${DEPLOYMENT}`, '--', 'node', '--input-type=module', '-e', PROBE, input],
    {},
  );
}

export async function verifyClientAddress(options = {}) {
  const result = await checkClientAddress({ probe: async (place, values) => clusterProbe(place, values), ...options });
  if (!result.ok) throw new Error(result.problems.join('; '));
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  verifyClientAddress().then(
    ({ outside, mesh }) => {
      console.log(`outside the mesh: ${JSON.stringify(outside)}\ninside the mesh:  ${JSON.stringify(mesh)}\nok`);
    },
    (err) => {
      console.error(`check-client-address: ${err.message}`);
      process.exit(1);
    },
  );
}
