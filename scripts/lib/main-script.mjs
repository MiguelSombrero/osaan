import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Whether Node was started with the module of this `import.meta.url`. Not `import.meta.main`:
// before Node 24.2 it is undefined, and `make doctor` has to run there to name the old Node.
export function isMainScript(url) {
  const started = process.argv[1];
  // Node resolves symlinks in the module's URL, but not in argv.
  return Boolean(started) && existsSync(started) && realpathSync(started) === fileURLToPath(url);
}
