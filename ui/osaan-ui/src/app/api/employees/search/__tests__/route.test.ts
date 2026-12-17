import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/server-api', () => ({
  fetchWithAuth: vi.fn(),
}));

import { fetchWithAuth } from '@/lib/server-api';
import { GET } from '../route';

function getRequest(query: string) {
  return new NextRequest(`http://localhost/api/employees/search${query}`);
}

describe('GET /api/employees/search', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
  });

  const JAVA = 'bbbbbbbb-0000-4000-8000-00000000000a';
  const DOCKER = 'bbbbbbbb-0000-4000-8000-00000000000b';

  it('returns 400 and does not call the backend for a rating of 6', async () => {
    const response = await GET(getRequest(`?condition=${JAVA}:6`));

    expect(response.status).toBe(400);
    expect((await response.json()).title).toBe('Validation failed');
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('forwards every condition, not only the last, to the backend', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue([]);
    const response = await GET(getRequest(`?condition=${JAVA}:4&condition=${DOCKER}:3`));

    expect(response.status).toBe(200);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String),
      `/v1/competences/search?condition=${JAVA}%3A4&condition=${DOCKER}%3A3`,
      expect.objectContaining({ accessToken: null })
    );
  });
});
