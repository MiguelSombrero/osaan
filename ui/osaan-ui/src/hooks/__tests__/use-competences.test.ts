import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { describe, it, expect, vi } from 'vitest';
import {
  getCreateCompetencesMockHandler,
  getCreateCompetencesMockHandler500,
  getDeleteCompetenceMockHandler,
  getDeleteCompetenceMockHandler500,
  getGetProfileMockHandler,
  getUpdateCompetenceRatingMockHandler,
  getUpdateCompetenceRatingMockHandler500,
} from '@/api/generated/competences/competences.msw';
import {
  useCompetences,
  useDeleteCompetence,
  useUpdateCompetenceRating,
  useSaveCompetences,
} from '@/hooks/use-competences';
import { createTestQueryClient } from '@/test/renderWithProviders';
import { mockCompetenceProfile, MOCK_EMPLOYEE_ID } from '@/test/mocks/data';
import { server } from '@/test/mocks/server';

const [java] = mockCompetenceProfile.competences;
const SKILL_ID = '55555555-5555-4555-8555-555555555551';

function createWrapper() {
  const queryClient = createTestQueryClient();
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children);
  };
}

/** The profile read and one write in the same tree, as the page uses them, counting the reads. */
function profileReads() {
  const reads = vi.fn();
  server.use(
    getGetProfileMockHandler(() => {
      reads();
      return mockCompetenceProfile;
    })
  );
  return reads;
}

describe('useCompetences', () => {
  it('fetches and returns the competence profile', async () => {
    server.use(getGetProfileMockHandler(mockCompetenceProfile));

    const { result } = renderHook(() => useCompetences(MOCK_EMPLOYEE_ID), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.competences).toHaveLength(2);
    expect(result.current.data?.competences?.[0].skillName).toBe('Java');
    expect(result.current.data?.employee?.id).toBe(MOCK_EMPLOYEE_ID);
  });

  it('accepts a profile without an employee, as the service sends for a new user', async () => {
    server.use(getGetProfileMockHandler({ competences: [], employee: null }));

    const { result } = renderHook(() => useCompetences(MOCK_EMPLOYEE_ID), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.employee).toBeNull();
  });

  it('does not fetch when employeeId is undefined', () => {
    const { result } = renderHook(() => useCompetences(undefined), {
      wrapper: createWrapper(),
    });

    expect(result.current.fetchStatus).toBe('idle');
    expect(result.current.data).toBeUndefined();
  });
});

describe('useDeleteCompetence', () => {
  it('deletes the competence at the profile URL and reads the profile again', async () => {
    const reads = profileReads();
    const deleted = vi.fn();
    server.use(
      getDeleteCompetenceMockHandler((info) => {
        deleted(info.params);
      })
    );

    const { result } = renderHook(
      () => ({ profile: useCompetences(MOCK_EMPLOYEE_ID), remove: useDeleteCompetence(MOCK_EMPLOYEE_ID) }),
      { wrapper: createWrapper() }
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

    result.current.remove.mutate(java.id);

    await waitFor(() => expect(result.current.remove.isSuccess).toBe(true));
    expect(deleted).toHaveBeenCalledWith(
      expect.objectContaining({ employeeId: MOCK_EMPLOYEE_ID, id: java.id })
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  });

  it('reports error when DELETE fails', async () => {
    server.use(getDeleteCompetenceMockHandler500({ error: 'Failed to delete competence' }));

    const { result } = renderHook(() => useDeleteCompetence(MOCK_EMPLOYEE_ID), {
      wrapper: createWrapper(),
    });

    result.current.mutate(java.id);

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('useUpdateCompetenceRating', () => {
  it('sends the rating to the competence URL and reads the profile again', async () => {
    const reads = profileReads();
    const patched = vi.fn();
    server.use(
      getUpdateCompetenceRatingMockHandler(async ({ params, request }) => {
        patched(params, await request.json());
        return { ...java, rating: 5, skillId: SKILL_ID };
      })
    );

    const { result } = renderHook(
      () => ({
        profile: useCompetences(MOCK_EMPLOYEE_ID),
        update: useUpdateCompetenceRating(MOCK_EMPLOYEE_ID),
      }),
      { wrapper: createWrapper() }
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

    result.current.update.mutate({ competenceId: java.id, rating: 5 });

    await waitFor(() => expect(result.current.update.isSuccess).toBe(true));
    expect(patched).toHaveBeenCalledWith(
      expect.objectContaining({ employeeId: MOCK_EMPLOYEE_ID, id: java.id }),
      { rating: 5 }
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  });

  it('reports error when PATCH fails', async () => {
    server.use(getUpdateCompetenceRatingMockHandler500({ error: 'Failed to update competence' }));

    const { result } = renderHook(() => useUpdateCompetenceRating(MOCK_EMPLOYEE_ID), {
      wrapper: createWrapper(),
    });

    result.current.mutate({ competenceId: java.id, rating: 2 });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('useSaveCompetences', () => {
  it('posts the skills as a bare array and reads the profile again', async () => {
    const reads = profileReads();
    const posted = vi.fn();
    server.use(
      getCreateCompetencesMockHandler(async ({ request }) => {
        posted(await request.json());
        return [{ skillId: SKILL_ID, rating: 3 }];
      })
    );

    const { result } = renderHook(
      () => ({ profile: useCompetences(MOCK_EMPLOYEE_ID), save: useSaveCompetences(MOCK_EMPLOYEE_ID) }),
      { wrapper: createWrapper() }
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

    result.current.save.mutate([{ skillId: SKILL_ID, rating: 3 }]);

    await waitFor(() => expect(result.current.save.isSuccess).toBe(true));
    expect(posted).toHaveBeenCalledWith([{ skillId: SKILL_ID, rating: 3 }]);
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  });

  it('reports error when POST fails', async () => {
    server.use(getCreateCompetencesMockHandler500({ error: 'Failed to create competences' }));

    const { result } = renderHook(() => useSaveCompetences(MOCK_EMPLOYEE_ID), {
      wrapper: createWrapper(),
    });

    result.current.mutate([{ skillId: SKILL_ID, rating: 3 }]);

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
