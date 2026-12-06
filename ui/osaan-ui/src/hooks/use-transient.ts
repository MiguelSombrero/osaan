'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * A notice that shows for a while and goes. Showing another one replaces it and restarts the
 * clock, so an older notice's timer never hides a newer one.
 */
function useTransient<T>(): [T | null, (value: T, ms: number) => void] {
  const [value, setValue] = useState<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = useCallback((next: T, ms: number) => {
    clearTimeout(timer.current);
    setValue(next);
    timer.current = setTimeout(() => setValue(null), ms);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return [value, show];
}

export { useTransient };
