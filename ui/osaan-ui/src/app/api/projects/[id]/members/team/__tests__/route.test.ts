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
const body = { members: [{ employeeId, allocation: 0 }] };
const params = { params: Promise.resolve({ id }) };
const request = (body: object) => new Request('http://localhost/api/projects/' + id + '/members/team', {
  method: 'POST', body: JSON.stringify(body),
});

describe('POST /api/projects/[id]/members/team', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset().mockResolvedValue([body.members[0]]);
    vi.mocked(requireManagerAccess).mockResolvedValue('checked-token');
  });

  it('adds the team with the manager token', async () => {
    const response = await POST(request(body), params);
    expect(response.status).toBe(201);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/projects/' + id + '/members/team',
      expect.objectContaining({ method: 'POST', accessToken: 'checked-token' }));
    expect(JSON.parse(vi.mocked(fetchWithAuth).mock.calls[0][2]?.body as string)).toEqual(body);
  });

  it('passes on who was refused and why', async () => {
    const problem = {
      type: 'urn:osaan:problem:team-refused',
      refusals: [{ employeeId, problem: 'urn:osaan:problem:allocation-capacity-exceeded', free: 20 }],
    };
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(409, problem));
    const response = await POST(request(body), params);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject(problem);
  });

  it('rejects a team with a missing allocation', async () => {
    expect((await POST(request({ members: [{ employeeId }] }), params)).status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });
});
