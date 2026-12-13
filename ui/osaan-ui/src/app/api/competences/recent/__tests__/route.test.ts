import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server-api', () => ({
  fetchWithAuth: vi.fn(),
}));

import { fetchWithAuth } from '@/lib/server-api';
import { GET } from '../route';

describe('GET /api/competences/recent', () => {
  it('passes the service’s recent ratings through', async () => {
    const ratings = [{ firstName: 'Jari', skillName: 'java', rating: 4 }];
    vi.mocked(fetchWithAuth).mockResolvedValue(ratings);

    const response = await GET();

    expect(await response.json()).toEqual(ratings);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String),
      '/v1/competences/recent',
      expect.objectContaining({ method: 'GET' })
    );
  });
});
