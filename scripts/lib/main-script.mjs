import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Whether Node was started with the module of this `import.meta.url`. Not `import.meta.main`:
// before Node 24.2 it is undefined, and `make doctor` has to run there to name the old Node.
export function isMainScript(url) {
  const started = process.argv[1];
  // Node resolves symlinks in the module's URL, but not in argv.
  return Boolean(started) && existsSync(started) && realpathSync(started) === fileURLToPath(url);
}

// Runs `main` with the command's arguments when Node was started with this module. It exits with
// the code `main` returns, if any, or prints the error under `name` and exits with `failure`.
export async function runMain(url, name, main, { failure = 1 } = {}) {
  if (!isMainScript(url)) return;
  try {
    const code = await main(process.argv.slice(2));
    if (code !== undefined) process.exit(code);
  } catch (err) {
    console.error(`${name}: ${err.message}`);
    process.exit(failure);
  }
}
