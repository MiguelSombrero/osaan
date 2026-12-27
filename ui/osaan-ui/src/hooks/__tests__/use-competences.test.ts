import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import {
  getCreateCompetencesMockHandler,
  getDeleteCompetenceMockHandler,
  getGetOwnRatingHistoryMockHandler,
  getGetProfileMockHandler,
  getUpdateCompetenceRatingMockHandler,
} from '@/api/generated/competences/competences.msw';
import {
  useCompetences,
  useDeleteCompetence,
  useOwnRatingHistory,
  useUpdateCompetenceRating,
  useSaveCompetences,
} from '@/hooks/use-competences';
import { Providers } from '@/test/renderWithProviders';
import { mockCompetenceProfile, MOCK_EMPLOYEE_ID } from '@/test/mocks/data';
import { server } from '@/test/mocks/server';

const [java] = mockCompetenceProfile.competences;
const SKILL_ID = '55555555-5555-4555-8555-555555555551';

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

    const { result } = renderHook(() => useCompetences(), {
      wrapper: Providers,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.competences).toHaveLength(2);
    expect(result.current.data?.competences?.[0].skillName).toBe('Java');
    expect(result.current.data?.employee?.id).toBe(MOCK_EMPLOYEE_ID);
  });

  it('accepts a profile without an employee, as the service sends for a new user', async () => {
    server.use(getGetProfileMockHandler({ competences: [], employee: null }));

    const { result } = renderHook(() => useCompetences(), {
      wrapper: Providers,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.employee).toBeNull();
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
      () => ({ profile: useCompetences(), remove: useDeleteCompetence() }),
      { wrapper: Providers }
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

    result.current.remove.mutate({ id: java.id });

    await waitFor(() => expect(result.current.remove.isSuccess).toBe(true));
    expect(deleted).toHaveBeenCalledWith(expect.objectContaining({ id: java.id }));
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  });
});

describe('useUpdateCompetenceRating', () => {
  it('sends the rating to the competence URL and reads the profile again', async () => {
    const reads = profileReads();
    const patched = vi.fn();
    server.use(
      getUpdateCompetenceRatingMockHandler(async ({ params, request }) => {
        patched(params, await request.json());
        return { employeeId: mockCompetenceProfile.employee.id, ...java, rating: 5, skillId: SKILL_ID };
      })
    );

    const { result } = renderHook(
      () => ({
        profile: useCompetences(),
        update: useUpdateCompetenceRating(),
      }),
      { wrapper: Providers }
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

    result.current.update.mutate({ id: java.id, data: { rating: 5 } });

    await waitFor(() => expect(result.current.update.isSuccess).toBe(true));
    expect(patched).toHaveBeenCalledWith(expect.objectContaining({ id: java.id }), { rating: 5 });
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  });
});

describe('useSaveCompetences', () => {
  it('posts the skills as a bare array and reads the profile again', async () => {
    const reads = profileReads();
    const posted = vi.fn();
    server.use(
      getCreateCompetencesMockHandler(async ({ request }) => {
        posted(await request.json());
        return [{ id: 'new', employeeId: mockCompetenceProfile.employee.id, skillId: SKILL_ID, rating: 3 }];
      })
    );

    const { result } = renderHook(
      () => ({ profile: useCompetences(), save: useSaveCompetences() }),
      { wrapper: Providers }
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

    result.current.save.mutate({ data: [{ skillId: SKILL_ID, rating: 3 }] });

    await waitFor(() => expect(result.current.save.isSuccess).toBe(true));
    expect(posted).toHaveBeenCalledWith([{ skillId: SKILL_ID, rating: 3 }]);
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  });
});

describe('useOwnRatingHistory', () => {
  it('is read afresh, with nothing old shown, after a rating changes', async () => {
    const reads = vi.fn();
    server.use(
      getGetOwnRatingHistoryMockHandler(() => {
        reads();
        return [];
      }),
      getUpdateCompetenceRatingMockHandler()
    );
    const { result } = renderHook(
      () => ({ history: useOwnRatingHistory(), update: useUpdateCompetenceRating() }),
      { wrapper: Providers }
    );
    await waitFor(() => expect(result.current.history.isSuccess).toBe(true));

    await result.current.update.mutateAsync({ id: java.id!, data: { rating: 4 } });

    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  });
});
