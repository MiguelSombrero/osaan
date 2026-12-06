// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = path.resolve(__dirname, '..');
const LOCALES = path.resolve(SRC, '../public/locales');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'generated', 'test'].includes(entry.name) ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

// What the code asks for with a literal key: t('key'), i18n.t('key'). A `defaultValue` does not
// count: it hides a missing key from the Finnish user, who is served the English text.
const literalKeys = sourceFiles(SRC).flatMap((file) =>
  [...readFileSync(file, 'utf8').matchAll(/\bt\(\s*(['"])([^'"\\]+)\1/g)].map((match) => ({ key: match[2], file: path.relative(SRC, file) }))
);

const lookup = (messages: unknown, key: string) =>
  key.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), messages);

describe('the translations', () => {
  it('finds the keys the code asks for', () => {
    expect(literalKeys.length).toBeGreaterThan(50);
  });

  it.each(['fi', 'en'])('hold every literal t() key in %s', (language) => {
    const messages = JSON.parse(readFileSync(path.join(LOCALES, `${language}.json`), 'utf8'));
    const missing = literalKeys.filter(({ key }) => typeof lookup(messages, key) !== 'string').map(({ key, file }) => `${key} (${file})`);
    expect(missing).toEqual([]);
  });
});
