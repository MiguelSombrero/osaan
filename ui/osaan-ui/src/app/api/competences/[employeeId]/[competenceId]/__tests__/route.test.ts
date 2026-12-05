import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/server-api', () => ({
  fetchWithAuth: vi.fn(),
}));

import { fetchWithAuth } from '@/lib/server-api';
import { DELETE, PATCH } from '../route';

function patchRequest(body: unknown) {
  return new NextRequest('http://localhost/api/competences/e1/c1', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

const competenceId = '9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f';
const ctx = { params: Promise.resolve({ employeeId: 'e1', competenceId }) };

// Next decodes %2F in a dynamic segment, so the handler sees the raw `../`.
const badIds = [
  ['an encoded ../', decodeURIComponent('..%2F..%2Fv1%2Fcompetences%3Fx%3D1')],
  ['a non-UUID', 'c1'],
];

function badIdContext(badId: string) {
  return { params: Promise.resolve({ employeeId: 'e1', competenceId: badId }) };
}

describe('DELETE /api/competences/[employeeId]/[competenceId]', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
  });

  it.each(badIds)('returns 400 and calls no service for %s', async (_name, badId) => {
    const request = new NextRequest('http://localhost/api/competences/e1/x', { method: 'DELETE' });
    const response = await DELETE(request, badIdContext(badId));

    expect(response.status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('deletes the competence upstream and answers 204', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue(undefined);
    const request = new NextRequest('http://localhost/api/competences/e1/c', { method: 'DELETE' });

    const response = await DELETE(request, ctx);

    expect(response.status).toBe(204);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String),
      `/v1/competences/${competenceId}`,
      expect.objectContaining({ method: 'DELETE' })
    );
  });
});

describe('PATCH /api/competences/[employeeId]/[competenceId]', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
  });

  it.each(badIds)('returns 400 and calls no service for %s', async (_name, badId) => {
    const response = await PATCH(patchRequest({ rating: 4 }), badIdContext(badId));

    expect(response.status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('returns 400 for a missing rating', async () => {
    const response = await PATCH(patchRequest({}), ctx);
    expect(response.status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('forwards a valid rating update', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue({ id: competenceId, skillName: 'Rust', rating: 4 });
    const response = await PATCH(patchRequest({ rating: 4 }), ctx);
    expect(response.status).toBe(200);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String),
      `/v1/competences/${competenceId}`,
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ rating: 4 }) })
    );
  });
});
