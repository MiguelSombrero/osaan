import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTransient } from '@/hooks/use-transient';

describe('useTransient', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows a value for the time it was given', () => {
    const { result } = renderHook(() => useTransient<string>());

    act(() => result.current[1]('saved', 1000));
    expect(result.current[0]).toBe('saved');

    act(() => vi.advanceTimersByTime(1000));
    expect(result.current[0]).toBeNull();
  });

  it('keeps a newer value for its own time, whatever the older one had left', () => {
    const { result } = renderHook(() => useTransient<string>());

    act(() => result.current[1]('first', 1000));
    act(() => vi.advanceTimersByTime(600));
    act(() => result.current[1]('second', 1000));

    act(() => vi.advanceTimersByTime(600));
    expect(result.current[0]).toBe('second');

    act(() => vi.advanceTimersByTime(400));
    expect(result.current[0]).toBeNull();
  });
});
