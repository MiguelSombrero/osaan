import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import { useAddSkill, useSkills } from '@/hooks/use-skills';
import { Providers } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';

describe('useAddSkill', () => {
  it('reads the search again, which the added skill is now part of', async () => {
    const reads = vi.fn();
    server.use(getGetSkillsMockHandler(() => {
      reads();
      return { page: 0, size: 12, totalElements: 0, totalPages: 1, first: true, last: true, skills: [] };
    }));
    const { result } = renderHook(() => ({ search: useSkills({ query: 'elm' }), add: useAddSkill() }), {
      wrapper: Providers,
    });
    await waitFor(() => expect(result.current.search.isSuccess).toBe(true));

    await result.current.add.mutateAsync({ data: { name: 'elm' } });

    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  });
});
