// @vitest-environment node
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { fetchWithAuth } from '@/lib/server-api';
import { GET } from '../route';

vi.mock('@/lib/auth/manager-access', () => ({ requireManagerAccess: vi.fn() }));
vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));

const ids = ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'];
const url = 'http://localhost/api/competences/employees';

describe('GET /api/competences/employees', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
    vi.mocked(requireManagerAccess).mockResolvedValue('checked-token');
  });

  it('forwards every employee ID with the checked manager token', async () => {
    const skills = ids.map((employeeId) => ({ employeeId, competences: [] }));
    vi.mocked(fetchWithAuth).mockResolvedValue(skills);
    const query = '?' + ids.map((id) => 'employeeIds=' + id).join('&');

    const response = await GET(new NextRequest(url + query));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(skills);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String), '/v1/competences/employees' + query, expect.objectContaining({ accessToken: 'checked-token' }),
    );
  });

  it('requires at least one employee ID before calling the service', async () => {
    expect((await GET(new NextRequest(url))).status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });
});
