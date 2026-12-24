// @vitest-environment node
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAccessToken } from '@/lib/auth/tokens';
import { fetchWithAuth } from '@/lib/server-api';
import { GET } from '../route';

vi.mock('@/lib/auth/tokens', () => ({ getAccessToken: vi.fn() }));
vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));
vi.mock('@/lib/config', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/config')>()),
  isKeycloakEnabled: true,
}));

const id = 'aaaaaaaa-0000-0000-0000-000000000001';

const tokenWithRole = (role: string) =>
  ['header', Buffer.from(JSON.stringify({ realm_access: { roles: [role] } })).toString('base64url'), 'signature'].join('.');

const read = (employeeId: string) =>
  GET(new NextRequest(`http://localhost/api/competences/employees/${encodeURIComponent(employeeId)}/history`), {
    params: Promise.resolve({ employeeId }),
  });

describe('GET /api/competences/employees/[employeeId]/history', () => {
  beforeEach(() => {
    vi.mocked(getAccessToken).mockReset();
    vi.mocked(fetchWithAuth).mockReset();
  });

  it.each(['MANAGER', 'ADMIN'])('answers a %s the history, with the token whose role was checked', async (role) => {
    const token = tokenWithRole(role);
    const history = [{ competenceId: 'cccccccc-0000-0000-0000-000000000001', ratings: [{ rating: 3, ratedAt: null }] }];
    vi.mocked(getAccessToken).mockResolvedValue(token);
    vi.mocked(fetchWithAuth).mockResolvedValue(history);

    const response = await read(id);

    expect(await response.json()).toStrictEqual(history);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String), `/v1/competences/employees/${id}/history`, expect.objectContaining({ method: 'GET', accessToken: token }),
    );
  });

  it('refuses a plain user before any service is called', async () => {
    vi.mocked(getAccessToken).mockResolvedValue(tokenWithRole('USER'));

    expect((await read(id)).status).toBe(404);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('refuses a malformed ID before calling a service', async () => {
    vi.mocked(getAccessToken).mockResolvedValue(tokenWithRole('MANAGER'));

    expect((await read('../search')).status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });
});
