'use client';

import { useSyncExternalStore } from 'react';

// Tailwind's `md`
const WIDE = '(min-width: 48rem)';

function subscribe(onChange: () => void) {
  const media = window.matchMedia?.(WIDE);
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}

/** For a layout whose reading order, not only its look, differs between a phone and a wider screen */
export function useIsWide(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(WIDE).matches ?? true, () => true);
}
