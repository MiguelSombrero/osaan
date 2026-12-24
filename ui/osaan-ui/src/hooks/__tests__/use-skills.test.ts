import { renderHook } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { useRemovedSkills } from '@/hooks/use-skills';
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
});
