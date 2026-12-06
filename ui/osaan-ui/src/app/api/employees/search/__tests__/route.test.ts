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

  it.each(['?minRating=3', '?skillName=%20%20&minRating=3'])(
    'returns 400 and does not call the backend for %s',
    async (query) => {
      const response = await GET(getRequest(query));
      expect(response.status).toBe(400);
      const json = await response.json();
      expect(json.title).toBe('Validation failed');
      expect(fetchWithAuth).not.toHaveBeenCalled();
    }
  );

  it('forwards valid params to the backend', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue([]);
    const response = await GET(getRequest('?skillName=Rust&minRating=3'));

    expect(response.status).toBe(200);
    // The browser's minRating is the service's rating
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String),
      '/v1/competences/search?skillName=Rust&rating=3',
      expect.objectContaining({ accessToken: null })
    );
  });
});
