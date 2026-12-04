import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { Providers } from '@/test/utils/renderWithProviders';
import { skillsParams, useSkillSearchParams } from '../useSkillSearchParams';

describe('useSkillSearchParams', () => {
  beforeEach(() => {
    vi.clearAllTimers();
  });

  afterEach(() => {
    vi.clearAllTimers();
  });

  describe('initial state', () => {
    it('returns default values when no URL params exist', () => {
      const { result } = renderHook(() => useSkillSearchParams(), {
        wrapper: ({ children }) => <Providers>{children}</Providers>,
      });

      expect(result.current.searchTerm).toBe('');
      expect(result.current.debouncedSearchTerm).toBe('');
      expect(result.current.page).toBe(0);
      expect(result.current.size).toBe(20);
      expect(result.current.order).toBe('asc');
    });

    it('restores state from URL params', () => {
      const { result } = renderHook(() => useSkillSearchParams(), {
        wrapper: ({ children }) => (
          <Providers initialRoute="/?search=react&page=2&size=50&order=desc">{children}</Providers>
        ),
      });

      expect(result.current.searchTerm).toBe('react');
      expect(result.current.page).toBe(2);
      expect(result.current.size).toBe(50);
      expect(result.current.order).toBe('desc');
    });
  });

  describe('edge cases', () => {
    it('handles invalid page param gracefully', () => {
      const { result } = renderHook(() => useSkillSearchParams(), {
        wrapper: ({ children }) => (
          <Providers initialRoute="/?page=invalid&size=20&order=asc">{children}</Providers>
        ),
      });

      // Should use default page
      expect(result.current.page).toBe(0);
    });

    it('handles invalid size param gracefully', () => {
      const { result } = renderHook(() => useSkillSearchParams(), {
        wrapper: ({ children }) => (
          <Providers initialRoute="/?page=0&size=notanumber&order=asc">{children}</Providers>
        ),
      });

      // Should use default size
      expect(result.current.size).toBe(20);
    });
  });
});

describe('skillsParams', () => {
  it('leaves out every value equal to the backend default', () => {
    expect(skillsParams('', 0, 20, 'asc')).toEqual({});
    expect(skillsParams('   ', 0, 20, 'asc')).toEqual({});
  });

  it('sends each value that differs from the default', () => {
    expect(skillsParams('java', 2, 50, 'desc')).toEqual({
      query: 'java',
      page: 2,
      size: 50,
      sort: ['name,desc'],
    });
  });

  it('is part of the hook result, built from the debounced search term', () => {
    const { result } = renderHook(() => useSkillSearchParams(), {
      wrapper: ({ children }) => (
        <Providers initialRoute="/?search=react&page=1&order=desc">{children}</Providers>
      ),
    });

    expect(result.current.params).toEqual({ query: 'react', page: 1, sort: ['name,desc'] });
  });
});
