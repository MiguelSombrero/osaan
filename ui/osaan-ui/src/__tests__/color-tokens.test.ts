// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..');
const HUES =
  'stone|saffron|slate|gray|zinc|neutral|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black';
const RAW_COLOURS = [
  new RegExp(`(?<![\\w-])(?:bg|text|border(?:-[trblxy])?|ring|outline|fill|stroke|from|via|to|shadow|decoration|divide|caret)-(?:${HUES})(?![a-z])`),
  /#(?:[0-9a-f]{3,4}){1,2}(?![\w-])/i,
  /\b(?:rgba?|hsla?)\(/,
];

describe('color tokens', () => {
  it('no file outside globals.css names a colour by hue or value', () => {
    const offenders = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.(tsx?|css)$/.test(file) && !/__tests__|\.test\./.test(file))
      .filter((file) => file !== join('app', 'globals.css'))
      .flatMap((file) => {
        const lines = readFileSync(join(SRC, file), 'utf8').split('\n');
        return lines.flatMap((line, i) =>
          RAW_COLOURS.some((pattern) => pattern.test(line)) ? [`${relative(SRC, join(SRC, file))}:${i + 1}`] : [],
        );
      });

    expect(offenders).toEqual([]);
  });
});
