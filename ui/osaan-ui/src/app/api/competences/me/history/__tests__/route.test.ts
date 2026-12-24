// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAccessToken } from '@/lib/auth/tokens';
import { fetchWithAuth } from '@/lib/server-api';
import { UpstreamError } from '@/lib/upstream-errors';
import { GET } from '../route';

vi.mock('@/lib/auth/tokens', () => ({ getAccessToken: vi.fn() }));
vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));
vi.mock('@/lib/config', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/config')>()),
  isKeycloakEnabled: true,
}));

const keycloakId = '8f14e45f-ceea-467a-9a36-5dd9e6a3d2c1';
const token = ['header', Buffer.from(JSON.stringify({ sub: keycloakId })).toString('base64url'), 'signature'].join('.');
const employeeId = 'aaaaaaaa-0000-0000-0000-000000000001';

const read = () => GET(new Request('http://localhost/api/competences/me/history'));

describe('GET /api/competences/me/history', () => {
  beforeEach(() => {
    vi.mocked(getAccessToken).mockReset().mockResolvedValue(token);
    vi.mocked(fetchWithAuth).mockReset();
  });

  it("reads the history of the employee the token names, whatever the browser says", async () => {
    const history = [{ competenceId: 'cccccccc-0000-0000-0000-000000000001', ratings: [] }];
    vi.mocked(fetchWithAuth).mockResolvedValueOnce({ id: employeeId }).mockResolvedValueOnce(history);

    const response = await read();

    expect(await response.json()).toStrictEqual(history);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    for (const [, , options] of vi.mocked(fetchWithAuth).mock.calls) {
      expect(options).toEqual(expect.objectContaining({ accessToken: token }));
    }
    expect(vi.mocked(fetchWithAuth).mock.calls.map(([, path]) => path)).toEqual([
      `/v1/employees/${keycloakId}`,
      `/v1/competences/employees/${employeeId}/history`,
    ]);
  });

  it('answers an empty history to a user who has saved nothing yet', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(404, { title: 'Not found' }));

    const response = await read();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);
  });

  it('fails, and reads no history, when the employee cannot be read', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(500, { title: 'Broken' }));

    expect((await read()).status).toBe(502);
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);
  });
});
