// The type-check, on route types generated here and now. tsconfig.json also includes .next/types
// (a build's) and .next/dev/types (`make preview`'s), which go stale when a route moves and which
// a running preview owns; this reads neither and writes neither.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const OWN_TYPES = '.next/typecheck';
// `next typegen` rewrites it to import the types it just made; `next dev` and the editor expect their own.
const ENV_FILE = 'next-env.d.ts';
const envFile = existsSync(ENV_FILE) ? readFileSync(ENV_FILE) : null;

function run(cmd, args, env = {}) {
  const { status } = spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, ...env } });
  return status ?? 1;
}

let status;
try {
  rmSync(OWN_TYPES, { recursive: true, force: true });
  status = run('npx', ['--no-install', 'next', 'typegen'], { OSAAN_TYPE_CHECK: 'true' })
    || run('npx', ['--no-install', 'tsc', '--noEmit', '-p', 'tsconfig.typecheck.json']);
} finally {
  if (envFile) writeFileSync(ENV_FILE, envFile);
  else rmSync(ENV_FILE, { force: true });
}
process.exit(status);
