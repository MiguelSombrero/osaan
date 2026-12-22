#!/usr/bin/env node
// Runs a command while holding the cluster lock, the Maven lock of this worktree, or both:
//   node scripts/with-lock.mjs --cluster --command setup-cluster -- ./setup-cluster.sh
// For commands that are not Node scripts of their own (see locks.mjs).
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainScript } from './lib/main-script.mjs';
import { acquire } from './locks.mjs';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');

export function parseArgs(argv) {
  const options = { cluster: false, maven: false, command: null, cwd: '.', run: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') {
      options.run = argv.slice(i + 1);
      break;
    }
    if (arg === '--cluster') options.cluster = true;
    else if (arg === '--maven') options.maven = true;
    else if (arg === '--command' || arg === '--cwd') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error(`${arg} needs a value`);
      options[arg.slice(2)] = value;
    } else throw new Error(`unknown argument "${arg}"`);
  }
  if (!options.command || options.run.length === 0 || (!options.cluster && !options.maven)) {
    throw new Error('usage: with-lock.mjs [--cluster] [--maven] --command <name> [--cwd <dir>] -- <command> [args]');
  }
  return options;
}

async function main(argv) {
  const options = parseArgs(argv);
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

if (isMainScript(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(`with-lock: ${err.message}`);
      process.exit(2);
    },
  );
}
