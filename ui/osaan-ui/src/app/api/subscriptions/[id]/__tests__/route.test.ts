import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/server-api', () => ({
  fetchWithAuth: vi.fn(),
}));

import { fetchWithAuth } from '@/lib/server-api';
import { DELETE } from '../route';

const id = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';

function deleteRequest(segment: string) {
  return new NextRequest(`http://localhost/api/subscriptions/${segment}`, { method: 'DELETE' });
}

describe('DELETE /api/subscriptions/[id]', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
  });

  // Next decodes %2F in a dynamic segment, so the handler sees the raw `../`.
  it.each([
    ['an encoded ../', decodeURIComponent('..%2F..%2Fv1%2Fsubscriptions%3Fall%3D1')],
    ['a non-UUID', 'not-a-uuid'],
  ])('returns 400 and calls no service for %s', async (_name, badId) => {
    const response = await DELETE(deleteRequest(encodeURIComponent(badId)), {
      params: Promise.resolve({ id: badId }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ title: 'Validation failed', status: 400 });
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('deletes the subscription upstream and answers 204', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue(undefined);

    const response = await DELETE(deleteRequest(id), { params: Promise.resolve({ id }) });

    expect(response.status).toBe(204);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String),
      `/v1/subscriptions/${id}`,
      expect.objectContaining({ method: 'DELETE' })
    );
  });
});
