// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { fetchWithAuth } from '@/lib/server-api';
import { UpstreamError } from '@/lib/upstream-errors';
import { POST } from '../route';

vi.mock('@/lib/auth/manager-access', () => ({ requireManagerAccess: vi.fn() }));
vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const employeeId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const body = { employeeId, allocation: 60 };
const params = { params: Promise.resolve({ id }) };
const request = (body: object) => new Request('http://localhost/api/projects/' + id + '/members', {
  method: 'POST', body: JSON.stringify(body),
});

describe('POST /api/projects/[id]/members', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset().mockResolvedValue(body);
    vi.mocked(requireManagerAccess).mockResolvedValue('checked-token');
  });

  it('adds a member with the manager token', async () => {
    const response = await POST(request(body), params);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(body);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/projects/' + id + '/members',
      expect.objectContaining({ method: 'POST', accessToken: 'checked-token' }));
    expect(JSON.parse(vi.mocked(fetchWithAuth).mock.calls[0][2]?.body as string)).toEqual(body);
  });

  it.each(['allocation-capacity-exceeded', 'project-full'])('keeps the %s refusal code', async (code) => {
    const type = 'urn:osaan:problem:' + code;
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(409, { type }));
    const response = await POST(request(body), params);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ type, status: 409 });
  });

  it('rejects an allocation outside the ten-point steps', async () => {
    expect((await POST(request({ ...body, allocation: 55 }), params)).status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });
});
