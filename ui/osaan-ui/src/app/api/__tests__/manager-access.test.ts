// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { getAccessToken } from '@/lib/auth/tokens';
import { fetchWithAuth } from '@/lib/server-api';
import { GET as search } from '../employees/search/route';
import { GET as listSubscriptions, POST as createSubscription } from '../subscriptions/route';
import { DELETE as deleteSubscription } from '../subscriptions/[id]/route';

vi.mock('@/lib/auth/tokens', () => ({ getAccessToken: vi.fn() }));
vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));
vi.mock('@/lib/config', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/config')>(),
  isKeycloakEnabled: true,
}));

const subscriptionId = 'c4a6f97b-2d51-49c7-8a7e-5f2d9a1e34b8';

function tokenWithRole(role: string) {
  const claims = Buffer.from(JSON.stringify({ realm_access: { roles: [role] } })).toString('base64url');
  return ['header', claims, 'signature'].join('.');
}

function searchRequest() {
  return new NextRequest('http://localhost/api/employees/search?condition=bbbbbbbb-0000-4000-8000-00000000000a:3');
}

describe('manager-only BFF routes', () => {
  beforeEach(() => {
    vi.mocked(getAccessToken).mockReset();
    vi.mocked(fetchWithAuth).mockReset().mockResolvedValue([]);
  });

  it.each([
    ['talent search', () => search(searchRequest())],
    ['talent search with missing parameters', () => search(new NextRequest('http://localhost/api/employees/search'))],
    ['subscription list', () => listSubscriptions(new NextRequest('http://localhost/api/subscriptions'))],
    ['subscription create', () => createSubscription(new NextRequest('http://localhost/api/subscriptions', {
      method: 'POST',
      body: JSON.stringify({ conditions: [{ skillId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', minRating: 3 }] }),
    }))],
    ['subscription delete', () => deleteSubscription(
      new NextRequest('http://localhost/api/subscriptions/' + subscriptionId, { method: 'DELETE' }),
      { params: Promise.resolve({ id: subscriptionId }) }
    )],
  ] as const)('returns 404 for a USER who requests %s', async (_label, request) => {
    vi.mocked(getAccessToken).mockResolvedValue(tokenWithRole('USER'));

    const response = await request();

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    expect(await response.json()).toMatchObject({ title: 'Not Found', status: 404 });
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it.each(['MANAGER', 'ADMIN'])('uses the authorized %s access token for the upstream request', async (role) => {
    const token = tokenWithRole(role);
    vi.mocked(getAccessToken).mockResolvedValue(token);

    const response = await search(searchRequest());

    expect(response.status).toBe(200);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String),
      '/v1/competences/search?condition=bbbbbbbb-0000-4000-8000-00000000000a%3A3',
      expect.objectContaining({ accessToken: token })
    );
  });
});
