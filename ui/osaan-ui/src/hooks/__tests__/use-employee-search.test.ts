import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { useEmployeeSearch } from '@/hooks/use-employee-search';
import { Providers } from '@/test/renderWithProviders';
import { mockEmployeeSearchResults } from '@/test/mocks/data';
import { server } from '@/test/mocks/server';
import { getSearchEmployeesMockHandler } from '@/api/generated/competences/competences.msw';

const JAVA = 'bbbbbbbb-0000-4000-8000-00000000000a';
const DOCKER = 'bbbbbbbb-0000-4000-8000-00000000000b';

describe('useEmployeeSearch', () => {
  it('does not fetch before search is called', () => {
    const { result } = renderHook(() => useEmployeeSearch(), { wrapper: Providers });

    expect(result.current.fetchStatus).toBe('idle');
    expect(result.current.data).toBeUndefined();
    expect(result.current.hasSearched).toBe(false);
  });

  it('searches by every condition when search is called', async () => {
    let requested: URL | undefined;
    server.use(
      getSearchEmployeesMockHandler(({ request }) => {
        requested = new URL(request.url);
        return mockEmployeeSearchResults;
      })
    );
    const { result } = renderHook(() => useEmployeeSearch(), { wrapper: Providers });

    act(() => {
      result.current.search({ condition: [`${JAVA}:3`, `${DOCKER}:4`] });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.hasSearched).toBe(true);
    expect(result.current.data).toHaveLength(mockEmployeeSearchResults.length);
    expect(result.current.data![0].firstName).toBe('Jane');
    expect(requested!.searchParams.getAll('condition')).toEqual([`${JAVA}:3`, `${DOCKER}:4`]);
  });
});
