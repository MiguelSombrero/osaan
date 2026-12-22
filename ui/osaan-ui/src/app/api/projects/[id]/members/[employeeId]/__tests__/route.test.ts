// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { fetchWithAuth } from '@/lib/server-api';
import { DELETE, PATCH } from '../route';

vi.mock('@/lib/auth/manager-access', () => ({ requireManagerAccess: vi.fn() }));
vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const employeeId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const path = '/projects/' + id + '/members/' + employeeId;
const params = { params: Promise.resolve({ id, employeeId }) };
const request = (method: string, body?: string) => new Request('http://localhost/api' + path, { method, body });

describe('/api/projects/[id]/members/[employeeId]', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
    vi.mocked(requireManagerAccess).mockResolvedValue('checked-token');
  });

  it('changes an allocation', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue({ employeeId, allocation: 50 });
    const body = '{"allocation":50}';
    const response = await PATCH(request('PATCH', body), params);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ employeeId, allocation: 50 });
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1' + path,
      expect.objectContaining({ method: 'PATCH', accessToken: 'checked-token', body }));
  });

  it('removes a member without a response body', async () => {
    const response = await DELETE(request('DELETE'), params);
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1' + path,
      expect.objectContaining({ method: 'DELETE', accessToken: 'checked-token' }));
  });

  it('rejects a malformed employee ID and does not forward the deletion', async () => {
    expect((await DELETE(request('DELETE'), { params: Promise.resolve({ id, employeeId: 'malformed' }) })).status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });
});
