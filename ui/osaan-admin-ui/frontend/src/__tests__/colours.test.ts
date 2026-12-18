import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(import.meta.dirname, '..');
// The theme is where colours are declared and tested; the client is generated.
const allowed = ['theme.ts', join('api', 'generated')];

const colour =
  /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(|@mui\/material\/colors|\bcolors\b.*from '@mui\/material'/gi;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (allowed.includes(relative(src, path))) return [];
    return entry.isDirectory() ? sourceFiles(path) : /\.(tsx?|css)$/.test(entry.name) ? [path] : [];
  });
}

describe('colours outside the theme', () => {
  it('no source file sets a colour of its own', () => {
    const found = sourceFiles(src).flatMap(file =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) =>
          line.match(colour) ? [`${relative(src, file)}:${i + 1}: ${line.trim()}`] : []
        )
    );

    expect(found).toEqual([]);
  });
});
