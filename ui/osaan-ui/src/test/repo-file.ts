import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** A file by its path from the repository root */
export function readRepoFile(path: string): string {
  // Searched upwards, not counted in `../`: Stryker runs the tests from a copy two directories deeper
  let directory = __dirname;
  while (!existsSync(join(directory, path))) {
    if (directory === dirname(directory)) throw new Error(`${path} is in no directory above ${__dirname}`);
    directory = dirname(directory);
  }
  return readFileSync(join(directory, path), 'utf8');
}
