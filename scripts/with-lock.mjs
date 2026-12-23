#!/usr/bin/env node
// Runs a command while holding the cluster lock, the Maven lock of this worktree, or both:
//   node scripts/with-lock.mjs --cluster --command setup-cluster -- ./setup-cluster.sh
// For commands that are not Node scripts of their own (see locks.mjs).
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runMain } from './lib/main-script.mjs';
import { acquire } from './locks.mjs';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');

function parseCommand(argv) {
  const end = argv.indexOf('--');
  const { values: options } = parseArgs({
    args: end === -1 ? argv : argv.slice(0, end),
    options: { cluster: { type: 'boolean' }, maven: { type: 'boolean' }, command: { type: 'string' }, cwd: { type: 'string', default: '.' } },
  });
  const run = end === -1 ? [] : argv.slice(end + 1);
  if (!options.command || run.length === 0 || (!options.cluster && !options.maven)) {
    throw new Error('usage: with-lock.mjs [--cluster] [--maven] --command <name> [--cwd <dir>] -- <command> [args]');
  }
  return { ...options, run };
}

async function main(argv) {
  const options = parseCommand(argv);
  const lock = acquire({ command: options.command, cluster: options.cluster, maven: options.maven });
  try {
    const [cmd, ...args] = options.run;
    const child = spawn(cmd, args, { cwd: join(ROOT, options.cwd), stdio: 'inherit' });
    // The command ends the run; this process only waits for it.
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
    return await new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', (status, signal) => resolve(status ?? (signal ? 128 + (signal === 'SIGINT' ? 2 : 15) : 1)));
    });
  } finally {
    lock.release();
  }
}

runMain(import.meta.url, 'with-lock', main, { failure: 2 });
