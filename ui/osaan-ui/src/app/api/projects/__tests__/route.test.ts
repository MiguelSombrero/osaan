// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { ManagerAccessDeniedError } from '@/lib/auth/errors';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { fetchWithAuth } from '@/lib/server-api';
import { UpstreamError, UpstreamUnavailableError } from '@/lib/upstream-errors';
import { GET, POST } from '../route';

vi.mock('@/lib/auth/manager-access', () => ({ requireManagerAccess: vi.fn() }));
vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));

const url = 'http://localhost/api/projects';
const project = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', name: 'A', memberCount: 0, members: [] };
const post = (body: object) => new NextRequest(url, { method: 'POST', body: JSON.stringify(body) });

beforeEach(() => {
  vi.mocked(fetchWithAuth).mockReset();
  vi.mocked(requireManagerAccess).mockReset().mockResolvedValue('checked-token');
});

describe('GET /api/projects', () => {
  it('forwards the checked token and returns the owner list', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue([project]);
    const response = await GET(new Request(url));
    expect(await response.json()).toEqual([project]);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/projects', expect.objectContaining({ accessToken: 'checked-token', method: 'GET' }));
  });

  it('hides the list from a user denied manager access', async () => {
    vi.mocked(requireManagerAccess).mockRejectedValue(new ManagerAccessDeniedError());
    expect((await GET(new Request(url))).status).toBe(404);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('returns a retryable failure if the service cannot be reached', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamUnavailableError('connection refused'));
    const response = await GET(new Request(url));
    expect(response.status).toBe(503);
    expect(response.headers.get('Retry-After')).toBe('5');
  });
});

describe('POST /api/projects', () => {
  it('forwards the trimmed name and description without a supplied owner', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue(project);
    const response = await POST(post({ name: ' A ', description: 'A description', ownerId: 'someone else' }));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(project);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/projects', expect.objectContaining({
      accessToken: 'checked-token', method: 'POST',
    }));
    expect(JSON.parse(String(vi.mocked(fetchWithAuth).mock.calls[0][2]?.body))).toEqual({ name: 'A', description: 'A description' });
  });

  it('rejects a name that is blank after trimming', async () => {
    expect((await POST(post({ name: '   ' }))).status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('preserves the service problem type for duplicate names', async () => {
    const type = 'urn:osaan:problem:project-name-duplicate';
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(409, { type, title: 'Conflict' }));
    const response = await POST(post({ name: 'A' }));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ type });
  });
});
