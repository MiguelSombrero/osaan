// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignInRequiredError } from '@/lib/auth/errors';
import { getAccessToken } from '@/lib/auth/tokens';
import { fetchWithAuth } from '@/lib/server-api';
import { UpstreamError } from '@/lib/upstream-errors';
import { GET } from '../route';

vi.mock('@/lib/auth/tokens', () => ({ getAccessToken: vi.fn() }));
vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));
const config = vi.hoisted(() => ({ keycloakEnabled: true }));
vi.mock('@/lib/config', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/config')>()),
  get isKeycloakEnabled() {
    return config.keycloakEnabled;
  },
}));

function token(claims: object) {
  return ['header', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'signature'].join('.');
}

const mikko = token({
  sub: '8f14e45f-ceea-467a-9a36-5dd9e6a3d2c1',
  // Keycloak's own realm roles come in the same claim as the app's
  realm_access: { roles: ['default-roles-osaan', 'USER', 'offline_access', 'MANAGER'] },
});
const record = { id: 'a1', keycloakId: '8f14e45f-ceea-467a-9a36-5dd9e6a3d2c1', firstName: 'Mikko', lastName: 'Virtanen', email: 'mikko.virtanen@example.com' };

describe('GET /api/employees/me', () => {
  beforeEach(() => {
    config.keycloakEnabled = true;
    vi.mocked(getAccessToken).mockReset().mockResolvedValue(mikko);
    vi.mocked(fetchWithAuth).mockReset().mockResolvedValue(record);
  });

  it("reads the signed-in user's own record with their own token and answers it with the app's roles", async () => {
    const response = await GET(new Request('http://localhost/api/employees/me'));

    expect(response.status).toBe(200);
    // The record is refreshed from Keycloak on every read, so no cache may keep an old one
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ employee: record, roles: ['MANAGER', 'USER'] });
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String),
      '/v1/employees/8f14e45f-ceea-467a-9a36-5dd9e6a3d2c1',
      expect.objectContaining({ method: 'GET', accessToken: mikko })
    );
  });

  it('answers no record, and still the roles, for a user the service does not know yet', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(404, { title: 'Not Found' }));

    const response = await GET(new Request('http://localhost/api/employees/me'));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ employee: null, roles: ['MANAGER', 'USER'] });
  });

  it('answers 401 without a session, and calls no service', async () => {
    vi.mocked(getAccessToken).mockRejectedValue(new SignInRequiredError());

    const response = await GET(new Request('http://localhost/api/employees/me'));

    expect(response.status).toBe(401);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it.each([
    ['a token with no sub', () => vi.mocked(getAccessToken).mockResolvedValue(token({ realm_access: { roles: ['USER'] } }))],
    ['sign-in switched off', () => { config.keycloakEnabled = false; }],
  ])('answers 401, and calls no service, with %s', async (_name, arrange) => {
    arrange();

    const response = await GET(new Request('http://localhost/api/employees/me'));

    expect(response.status).toBe(401);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('passes on a failure that is not a missing record', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(409, { title: 'Conflict' }));

    expect((await GET(new Request('http://localhost/api/employees/me'))).status).toBe(409);
  });
});
