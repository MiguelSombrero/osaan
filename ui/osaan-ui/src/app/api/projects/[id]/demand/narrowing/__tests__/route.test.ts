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
const params = { params: Promise.resolve({ id }) };
const request = (body: object) => new Request('http://localhost/api/projects/' + id + '/demand/narrowing', {
  method: 'POST', body: JSON.stringify(body),
});

describe('POST /api/projects/[id]/demand/narrowing', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset().mockResolvedValue({ id, people: 1, competences: [] });
    vi.mocked(requireManagerAccess).mockResolvedValue('checked-token');
  });

  it('asks the service to narrow with the manager token', async () => {
    const response = await POST(request({ employeeId }), params);
    expect(response.status).toBe(200);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/projects/' + id + '/demand/narrowing',
      expect.objectContaining({ method: 'POST', accessToken: 'checked-token' }));
    expect(JSON.parse(vi.mocked(fetchWithAuth).mock.calls[0][2]?.body as string)).toEqual({ employeeId });
  });

  it('passes a refusal on with its type', async () => {
    const problem = { type: 'urn:osaan:problem:demand-all-met', title: 'Conflict', status: 409 };
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(409, problem));
    const response = await POST(request({ employeeId }), params);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ type: problem.type });
  });

  it('rejects a request that names nobody', async () => {
    expect((await POST(request({}), params)).status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });
});
