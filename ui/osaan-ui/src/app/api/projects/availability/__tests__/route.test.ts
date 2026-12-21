// @vitest-environment node
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ManagerAccessDeniedError } from '@/lib/auth/errors';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { fetchWithAuth } from '@/lib/server-api';
import { GET } from '../route';

vi.mock('@/lib/auth/manager-access', () => ({ requireManagerAccess: vi.fn() }));
vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));

const ids = ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'];
const url = 'http://localhost/api/projects/availability';
const query = '?' + ids.map((id) => 'employeeIds=' + id).join('&');

describe('GET /api/projects/availability', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
    vi.mocked(requireManagerAccess).mockResolvedValue('checked-token');
  });

  it('reads aggregate availability for both requested people', async () => {
    const availability = [{ employeeId: ids[0], free: 0 }, { employeeId: ids[1], free: 100 }];
    vi.mocked(fetchWithAuth).mockResolvedValue(availability);

    const response = await GET(new NextRequest(url + query));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(availability);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String), '/v1/availability' + query, expect.objectContaining({ accessToken: 'checked-token' }),
    );
  });

  it('rejects an empty batch before calling the service', async () => {
    expect((await GET(new NextRequest(url))).status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('keeps availability private when the caller fails the manager check', async () => {
    vi.mocked(requireManagerAccess).mockRejectedValue(new ManagerAccessDeniedError());
    expect((await GET(new NextRequest(url + query))).status).toBe(404);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });
});
