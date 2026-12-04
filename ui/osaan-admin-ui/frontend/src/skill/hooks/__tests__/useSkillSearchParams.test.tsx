import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { Providers } from '@/test/utils/renderWithProviders';
import { skillsParams, useSkillSearchParams } from '../useSkillSearchParams';

/** The hook's state on a page opened at `route`. */
const stateAt = (route = '/') =>
  renderHook(() => useSkillSearchParams(), {
    wrapper: ({ children }) => <Providers initialRoute={route}>{children}</Providers>,
  }).result.current;

describe('useSkillSearchParams', () => {
  it('returns default values when no URL params exist', () => {
    expect(stateAt()).toMatchObject({
      searchTerm: '',
      debouncedSearchTerm: '',
      page: 0,
      size: 20,
      order: 'asc',
    });
  });

  it('restores state from URL params', () => {
    expect(stateAt('/?search=react&page=2&size=50&order=desc')).toMatchObject({
      searchTerm: 'react',
      page: 2,
      size: 50,
      order: 'desc',
    });
  });

  it('falls back to the default page and size when the URL holds no number', () => {
    expect(stateAt('/?page=invalid&size=notanumber')).toMatchObject({ page: 0, size: 20 });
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
