import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/server-api', () => ({
  fetchWithAuth: vi.fn(),
}));

import { fetchWithAuth } from '@/lib/server-api';
import { GET, POST } from '../route';
import { GetProfileResponse } from '@/api/generated/zod/competences';

function postRequest(body: unknown) {
  return new NextRequest('http://localhost/api/competences/e1', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

const ctx = { params: Promise.resolve({ employeeId: 'e1' }) };

describe('GET /api/competences/[employeeId]', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
  });

  // What competence-profile-service sends for a signed-in user that has no employee row yet.
  it.each([
    ['a null employee', { competences: [], employee: null }],
    ['an absent employee and absent competences', {}],
  ])('passes %s through, as the generated schema accepts it', async (_name, body) => {
    vi.mocked(fetchWithAuth).mockResolvedValue(body);
    const response = await GET(new NextRequest('http://localhost/api/competences/e1'), ctx);
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json).toEqual(body);
    expect(GetProfileResponse.safeParse(json).success).toBe(true);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/competences');
  });
});

describe('POST /api/competences/[employeeId]', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
  });

  const SKILL_ID = '55555555-5555-4555-8555-555555555551';

  it('returns 400 for an invalid rating in the array', async () => {
    const response = await POST(postRequest([{ skillId: SKILL_ID, rating: 0 }]), ctx);
    expect(response.status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('returns 400 for a skill id that is not a UUID, before anything is forwarded', async () => {
    const response = await POST(postRequest([{ skillId: 's1', rating: 3 }]), ctx);
    expect(response.status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('returns 400 for a body that is not an array', async () => {
    const response = await POST(postRequest({ skillId: SKILL_ID, rating: 3 }), ctx);
    expect(response.status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('forwards a valid array body and returns 201', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue([]);
    const response = await POST(postRequest([{ skillId: SKILL_ID, rating: 3 }]), ctx);
    expect(response.status).toBe(201);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String),
      '/v1/competences',
      expect.objectContaining({ method: 'POST' })
    );
  });
});
