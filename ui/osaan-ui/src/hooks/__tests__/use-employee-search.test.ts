import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { describe, it, expect } from 'vitest';
import { useEmployeeSearch } from '@/hooks/use-employee-search';
import { createTestQueryClient } from '@/test/renderWithProviders';
import { mockEmployeeSearchResults } from '@/test/mocks/data';
import { server } from '@/test/mocks/server';
import {
  getSearchEmployeesMockHandler,
  getSearchEmployeesMockHandler500,
} from '@/api/generated/competences/competences.msw';

function createWrapper() {
  const queryClient = createTestQueryClient();
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children);
  };
}

describe('useEmployeeSearch', () => {
  it('does not fetch before search is called', () => {
    const { result } = renderHook(() => useEmployeeSearch(), { wrapper: createWrapper() });

    expect(result.current.fetchStatus).toBe('idle');
    expect(result.current.data).toBeUndefined();
    expect(result.current.hasSearched).toBe(false);
  });

  it('searches by skill name and minimum rating when search is called', async () => {
    let requested: URL | undefined;
    server.use(
      getSearchEmployeesMockHandler(({ request }) => {
        requested = new URL(request.url);
        return mockEmployeeSearchResults;
      })
    );
    const { result } = renderHook(() => useEmployeeSearch(), { wrapper: createWrapper() });

    act(() => {
      result.current.search({ skillName: 'Java', minRating: 3 });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.hasSearched).toBe(true);
    expect(result.current.data).toHaveLength(mockEmployeeSearchResults.length);
    expect(result.current.data![0].firstName).toBe('Jane');
    expect(Object.fromEntries(requested!.searchParams)).toEqual({ skillName: 'Java', minRating: '3' });
  });

  it('reports error when the search request fails', async () => {
    server.use(
      getSearchEmployeesMockHandler500({ error: 'Failed to search employees' })
    );

    const { result } = renderHook(() => useEmployeeSearch(), { wrapper: createWrapper() });

    act(() => {
      result.current.search({ skillName: 'Java', minRating: 1 });
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
