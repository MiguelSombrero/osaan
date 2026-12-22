// @vitest-environment node
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ManagerAccessDeniedError } from '@/lib/auth/errors';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { fetchWithAuth } from '@/lib/server-api';
import { GET } from '../route';

vi.mock('@/lib/auth/manager-access', () => ({ requireManagerAccess: vi.fn() }));
vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));

const request = (name: string) => new NextRequest('http://localhost/api/employees/by-name?name=' + encodeURIComponent(name));

describe('GET /api/employees/by-name', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
    vi.mocked(requireManagerAccess).mockResolvedValue('manager-token');
  });

  it('returns names and emails and sends the checked token with the trimmed query', async () => {
    const people = [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', firstName: 'Liisa', lastName: 'Laine', email: 'liisa@example.com' }];
    vi.mocked(fetchWithAuth).mockResolvedValue(people);
    const response = await GET(request(' Liisa Lai '));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(people);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/employees/by-name?name=Liisa+Lai',
      expect.objectContaining({ method: 'GET', accessToken: 'manager-token' }));
  });

  it('hides the employee directory from a non-manager', async () => {
    vi.mocked(requireManagerAccess).mockRejectedValue(new ManagerAccessDeniedError());
    expect((await GET(request('Liisa'))).status).toBe(404);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('rejects a blank name at the BFF', async () => {
    expect((await GET(request('  '))).status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });
});
