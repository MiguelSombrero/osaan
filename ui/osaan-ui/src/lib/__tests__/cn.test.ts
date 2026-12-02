import { describe, expect, it } from 'vitest';
import { cn } from '../cn';

// cn() is tailwind-merge over clsx. These classes are the app's own theme
// (src/app/globals.css) and the utilities its components pass to each other.
describe('cn', () => {
  it('keeps the last of two custom theme colours in the same group', () => {
    expect(cn('bg-saffron-600', 'bg-stone-200')).toBe('bg-stone-200');
    expect(cn('text-stone-600', 'text-error')).toBe('text-error');
    expect(cn('border-stone-200', 'border-saffron-600')).toBe('border-saffron-600');
  });

  it('keeps a colour and a size that share the text- prefix', () => {
    expect(cn('text-sm text-stone-600', 'text-saffron-700')).toBe('text-sm text-saffron-700');
    expect(cn('text-saffron-700', 'text-lg')).toBe('text-saffron-700 text-lg');
  });

  it('lets a variant and its base class coexist', () => {
    expect(cn('bg-saffron-600 hover:bg-saffron-700', 'hover:bg-stone-100')).toBe(
      'bg-saffron-600 hover:bg-stone-100'
    );
  });

  it('merges the Tailwind 4 renames and the important modifier', () => {
    expect(cn('outline-hidden', 'outline-dashed')).toBe('outline-dashed');
    expect(cn('backdrop-blur-sm', 'backdrop-blur-xs')).toBe('backdrop-blur-xs');
    expect(cn('p-4', 'p-6!')).toBe('p-4 p-6!');
    expect(cn('rounded-md', 'rounded-lg')).toBe('rounded-lg');
  });

  it('leaves the custom animation and expand utilities alone', () => {
    expect(cn('expandable', 'expandable-closed')).toBe('expandable expandable-closed');
    expect(cn('team-panel', 'watch-slip')).toBe('team-panel watch-slip');
  });

  it('merges the theme font families', () => {
    expect(cn('font-sans', 'font-display')).toBe('font-display');
    expect(cn('font-mono', 'font-sans')).toBe('font-sans');
  });

  it('drops falsy values like clsx', () => {
    expect(cn('p-2', false && 'p-4', undefined, null, { 'p-3': false })).toBe('p-2');
  });
});
