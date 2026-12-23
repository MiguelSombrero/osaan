// Runs a step's commands with their output both shown and kept, so that a failure can be read
// after the step has ended.
import { spawn } from 'node:child_process';

// Enough for any step here; the oldest part goes first, as a failure shows at the end.
const MAX_BYTES = 32 * 1024 * 1024;
// How long a finished command's pipes may stay open, held by a process it left behind.
const PIPE_GRACE_MS = 2_000;

export function stepOutput() {
  let chunks = [];
  let size = 0;
  return {
    // The Testkube execution the step started, by the name this run gave it.
    execution: null,
    begin() {
      chunks = [];
      size = 0;
      this.execution = null;
    },
    write(chunk) {
      const bytes = Buffer.from(chunk);
      chunks.push(bytes);
      size += bytes.length;
      while (size > MAX_BYTES && chunks.length > 1) size -= chunks.shift().length;
    },
    text: () => Buffer.concat(chunks).toString('utf8'),
  };
}

const flushed = (stream) => new Promise((resolve) => stream.write('', () => resolve()));

// Never rejects: `error` says why a command could not start.
export async function runTeed(cmd, args, { cwd, env = process.env, input, output } = {}) {
  const child = spawn(cmd, args, { cwd, env, stdio: [input === undefined ? 'inherit' : 'pipe', 'pipe', 'pipe'] });
  for (const [from, to] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
    from.on('data', (chunk) => output?.write(chunk));
    from.pipe(to, { end: false });
  }
  if (input !== undefined) {
    // A command that exits before it has read its input fails by its status.
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  }
  const result = await new Promise((resolve) => {
    let ended;
    child.on('error', (error) => resolve({ status: null, signal: null, error }));
    child.on('exit', (status, signal) => {
      ended = setTimeout(() => {
        child.stdout.destroy();
        child.stderr.destroy();
      }, PIPE_GRACE_MS);
      child.on('close', () => {
        clearTimeout(ended);
        resolve({ status, signal, error: null });
      });
    });
  });
  // Before the caller prints or exits: a pipe is written asynchronously.
  await Promise.all([flushed(process.stdout), flushed(process.stderr)]);
  return result;
}
