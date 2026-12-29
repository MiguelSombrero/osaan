import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/server-api', () => ({
  fetchWithAuth: vi.fn(),
}));

import { fetchWithAuth } from '@/lib/server-api';
import { UpstreamError } from '@/lib/upstream-errors';
import { GET, POST } from '../route';

function postRequest(body: unknown) {
  return new NextRequest('http://localhost/api/competences/me', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

describe('GET /api/competences/me', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
  });

  // What competence-profile-service sends for a signed-in user that has no employee row yet.
  it.each([
    ['a null employee', { competences: [], employee: null }],
    ['an absent employee and absent competences', {}],
  ])('passes %s through', async (_name, body) => {
    vi.mocked(fetchWithAuth).mockResolvedValue(body);
    const response = await GET();
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json).toEqual(body);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/competences', expect.objectContaining({ method: 'GET' }));
  });
});

describe('POST /api/competences/me', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
  });

  const SKILL_ID = '55555555-5555-4555-8555-555555555551';

  it.each([0, 101])('rejects %i skills before forwarding', async (count) => {
    const response = await POST(postRequest(Array(count).fill({ skillId: SKILL_ID, rating: 3 })));
    expect(response.status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('returns 400 for an invalid rating in the array', async () => {
    const response = await POST(postRequest([{ skillId: SKILL_ID, rating: 0 }]));
    expect(response.status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('passes the missing skill IDs through to My skills', async () => {
    const problem = { type: 'urn:osaan:problem:unknown-skill', missingSkillIds: [SKILL_ID] };
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(404, problem));

    const response = await POST(postRequest([{ skillId: SKILL_ID, rating: 3 }]));

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject(problem);
  });

  it('forwards a valid array body and returns 201', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue([]);
    const response = await POST(postRequest([{ skillId: SKILL_ID, rating: 3 }]));
    expect(response.status).toBe(201);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String),
      '/v1/competences',
      expect.objectContaining({ method: 'POST' })
    );
  });
});
