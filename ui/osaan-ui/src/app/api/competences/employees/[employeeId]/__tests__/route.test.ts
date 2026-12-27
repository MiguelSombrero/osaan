// @vitest-environment node
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchWithAuth } from '@/lib/server-api';
import { GET } from '../route';

vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));

const id = 'aaaaaaaa-0000-0000-0000-000000000001';

const read = (employeeId: string) =>
  GET(new NextRequest(`http://localhost/api/competences/employees/${encodeURIComponent(employeeId)}`), {
    params: Promise.resolve({ employeeId }),
  });

describe('GET /api/competences/employees/[employeeId]', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
  });

  it('answers the name, email and competences, and no roles or Keycloak id', async () => {
    const profile = {
      firstName: 'Liisa',
      lastName: 'Virtanen',
      email: 'liisa@example.com',
      competences: [{ id: 'cccccccc-0000-0000-0000-000000000001', skillName: 'java', rating: 4, approved: true }],
    };
    vi.mocked(fetchWithAuth).mockResolvedValue({ ...profile, keycloakId: 'liisa-subject', roles: ['USER'] });

    const response = await read(id);

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual(profile);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String), `/v1/competences/employees/${id}`, expect.objectContaining({ method: 'GET' }),
    );
  });

  it('refuses a malformed ID before calling a service', async () => {
    expect((await read('../search')).status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });
});
