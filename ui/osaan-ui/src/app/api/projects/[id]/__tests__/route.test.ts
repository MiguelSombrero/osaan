// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { fetchWithAuth } from '@/lib/server-api';
import { UpstreamError } from '@/lib/upstream-errors';
import { DELETE, GET, PATCH } from '../route';

vi.mock('@/lib/auth/manager-access', () => ({ requireManagerAccess: vi.fn() }));
vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const request = new Request('http://localhost/api/projects/' + id);
const params = (id: string) => ({ params: Promise.resolve({ id }) });

describe('GET /api/projects/[id]', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
    vi.mocked(requireManagerAccess).mockResolvedValue('checked-token');
  });

  it('returns the saved project with members', async () => {
    const project = {
      id, name: 'A', description: 'Saved', memberCount: 1,
      members: [{ employeeId: id, firstName: 'Jari', lastName: 'Mäkinen', allocation: 100 }],
    };
    vi.mocked(fetchWithAuth).mockResolvedValue(project);
    const response = await GET(request, params(id));
    expect(await response.json()).toEqual(project);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/projects/' + id, expect.objectContaining({
      method: 'GET', accessToken: 'checked-token',
    }));
  });

  it('validates the decoded path before forwarding', async () => {
    expect((await GET(request, params('malformed'))).status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it.each([[404, 404], [500, 502]])('answers upstream %i with status %i', async (upstream, status) => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(upstream));
    expect((await GET(request, params(id))).status).toBe(status);
  });
});

describe('PATCH /api/projects/[id]', () => {
  it('sends the trimmed details with the checked token and returns the saved project', async () => {
    vi.mocked(requireManagerAccess).mockResolvedValue('checked-token');
    const project = { id, name: 'Updated', description: 'Details', memberCount: 0, members: [] };
    vi.mocked(fetchWithAuth).mockReset().mockResolvedValue(project);
    const edit = new Request(request, {
      method: 'PATCH', body: JSON.stringify({ name: ' Updated ', description: 'Details' }),
    });

    const response = await PATCH(edit, params(id));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(project);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/projects/' + id, expect.objectContaining({
      method: 'PATCH', accessToken: 'checked-token',
    }));
    expect(JSON.parse(vi.mocked(fetchWithAuth).mock.calls[0][2]?.body as string)).toEqual({
      name: 'Updated', description: 'Details',
    });
  });
});

describe('DELETE /api/projects/[id]', () => {
  it('deletes the owner’s project without a body', async () => {
    vi.mocked(requireManagerAccess).mockResolvedValue('checked-token');
    vi.mocked(fetchWithAuth).mockReset();
    const response = await DELETE(new Request(request, { method: 'DELETE' }), params(id));
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/projects/' + id, expect.objectContaining({
      method: 'DELETE', accessToken: 'checked-token',
    }));
  });

  it('passes the checked token to the service and preserves its owner-only 404', async () => {
    vi.mocked(requireManagerAccess).mockResolvedValue('checked-token');
    vi.mocked(fetchWithAuth).mockReset().mockRejectedValue(new UpstreamError(404));
    const response = await DELETE(new Request(request, { method: 'DELETE' }), params(id));
    expect(response.status).toBe(404);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/projects/' + id, expect.objectContaining({
      method: 'DELETE', accessToken: 'checked-token',
    }));
  });
});
