// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import pairs from '../color-pairs.json';

const css = readFileSync(join(__dirname, '../globals.css'), 'utf8');
const root = css.match(/^:root\s*\{([^}]*)\}/m)?.[1] ?? '';
const tokens = new Map(
  [...root.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]),
);

function hex(token: string): string {
  const value = tokens.get(token);
  const reference = value?.match(/^var\((--[\w-]+)\)$/);
  if (reference) return hex(reference[1]);
  if (!value || !/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`${token} is not a colour token: ${value}`);
  return value;
}

/** WCAG 2.x relative luminance */
function luminance(colour: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(colour.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('color pairs', () => {
  it('every declared pair meets its WCAG contrast ratio', () => {
    const failures = pairs
      .map((pair) => ({ ...pair, ratio: contrast(hex(pair.fg), hex(pair.bg)) }))
      .filter((pair) => pair.ratio < pair.min)
      .map((pair) => `${pair.use}: ${pair.fg} on ${pair.bg} is ${pair.ratio.toFixed(2)}:1, needs ${pair.min}:1`);

    expect(failures).toEqual([]);
  });
});
