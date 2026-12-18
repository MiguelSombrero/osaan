import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { colorPairs, themeFor, tokens } from '@/theme';

const palette = themeFor('fi').palette as unknown as Record<string, unknown>;

function colorAt(path: string): string {
  const value = path
    .split('.')
    .reduce<unknown>((node, key) => (node as Record<string, unknown>)?.[key], palette);
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) {
    throw new Error(`${path} is not an opaque #rrggbb colour: ${String(value)}`);
  }
  return value;
}

/** WCAG 2.x relative luminance */
function luminance(colour: string): number {
  const [r, g, b] = [1, 3, 5]
    .map(i => parseInt(colour.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

// Found by walking up, as Stryker runs the tests from a copy a few folders deeper
function osaanUiCss(): string {
  for (let dir = import.meta.dirname; dir !== dirname(dir); dir = dirname(dir)) {
    const css = join(dir, 'ui/osaan-ui/src/app/globals.css');
    if (existsSync(css)) return css;
  }
  throw new Error("osaan-ui's globals.css not found above the tests");
}

describe('theme colour pairs', () => {
  it('every declared pair meets its WCAG contrast ratio', () => {
    const failures = colorPairs
      .map(pair => ({ ...pair, ratio: contrast(colorAt(pair.fg), colorAt(pair.bg)) }))
      .filter(pair => pair.ratio < pair.min)
      .map(
        pair =>
          `${pair.use}: ${pair.fg} on ${pair.bg} is ${pair.ratio.toFixed(2)}:1, needs ${pair.min}:1`
      );

    expect(failures).toEqual([]);
  });
});

describe('theme tokens', () => {
  it('have the values osaan-ui declares for the same names', () => {
    const css = readFileSync(osaanUiCss(), 'utf8');
    const root = css.match(/^:root\s*\{([^}]*)\}/m)?.[1] ?? '';
    const osaanUi = Object.fromEntries(
      [...root.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-f]{6})\s*;/gi)].map(([, name, value]) => [
        name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()),
        value,
      ])
    );

    const drifted = Object.entries(tokens).filter(([name, value]) => osaanUi[name] !== value);

    expect(drifted).toEqual([]);
  });
});
