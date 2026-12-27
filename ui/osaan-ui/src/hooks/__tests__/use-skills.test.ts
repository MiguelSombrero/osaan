import { renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import { useAddSkill, useRemovedSkills, useSkills } from '@/hooks/use-skills';
import { Providers } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';

const chosen = new Map([
  ['id-java', { name: 'java', rating: 4 as const }],
  ['id-elm', { name: 'elm', rating: 2 as const }],
  ['id-cobol', { name: 'cobol', rating: 1 as const }],
]);

describe('useRemovedSkills', () => {
  it('names the chosen skills that the catalogue no longer has under their name, or has as another skill', async () => {
    server.use(
      http.get('*/api/skills/by-name', ({ request }) => {
        const name = new URL(request.url).searchParams.get('name');
        // elm was rejected; cobol was rejected and added again
        if (name === 'elm') return HttpResponse.json({ title: 'Not Found', status: 404 }, { status: 404 });
        return HttpResponse.json({ id: name === 'java' ? 'id-java' : 'id-new', name });
      })
    );
    const { result } = renderHook(() => useRemovedSkills(), { wrapper: Providers });

    expect(await result.current(chosen)).toEqual(['id-elm', 'id-cobol']);
  });

  it('keeps a skill that could not be checked', async () => {
    server.use(http.get('*/api/skills/by-name', () => HttpResponse.json({ status: 500 }, { status: 500 })));
    const { result } = renderHook(() => useRemovedSkills(), { wrapper: Providers });

    expect(await result.current(chosen)).toEqual([]);
  });
});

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
