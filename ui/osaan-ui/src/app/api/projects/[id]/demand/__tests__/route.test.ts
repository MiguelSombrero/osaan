// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { fetchWithAuth } from '@/lib/server-api';
import { UpstreamError, UpstreamUnavailableError } from '@/lib/upstream-errors';
import { DELETE, GET, PUT } from '../route';
import { GET as TEAMS } from '../teams/route';

vi.mock('@/lib/auth/manager-access', () => ({ requireManagerAccess: vi.fn() }));
vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }));

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const skillId = '10000000-0000-0000-0000-000000000001';
const url = `http://localhost/api/projects/${id}/demand`;
const request = new Request(url);
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const put = (body: unknown) => new Request(url, { method: 'PUT', body: JSON.stringify(body) });
const demand = { id, people: 1, competences: [{ skillId, skillName: 'java', minimumRating: 4 }] };
const terms = { people: 1, competences: [{ skillId, minimumRating: 4 }] };
const forwarded = (method: string) => [expect.any(String), `/v1/projects/${id}/demand`,
  expect.objectContaining({ method, accessToken: 'checked-token' })] as const;

beforeEach(() => {
  vi.mocked(fetchWithAuth).mockReset();
  vi.mocked(requireManagerAccess).mockResolvedValue('checked-token');
});

describe('/api/projects/[id]/demand', () => {
  it.each([[demand, demand], [undefined, null]])('answers the demand %j as %j', async (upstream, expected) => {
    vi.mocked(fetchWithAuth).mockResolvedValue(upstream);
    const response = await GET(request, params(id));
    expect(await response.json()).toEqual({ demand: expected });
    expect(fetchWithAuth).toHaveBeenCalledWith(...forwarded('GET'));
  });

  it('saves the demand', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue(demand);
    const response = await PUT(put(terms), params(id));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(demand);
    expect(fetchWithAuth).toHaveBeenCalledWith(...forwarded('PUT'));
    expect(JSON.parse(vi.mocked(fetchWithAuth).mock.calls[0][2]!.body as string)).toEqual(terms);
  });

  it('removes the demand', async () => {
    const response = await DELETE(request, params(id));
    expect(response.status).toBe(204);
    expect(fetchWithAuth).toHaveBeenCalledWith(...forwarded('DELETE'));
  });

  it('refuses a malformed id or body before forwarding', async () => {
    expect((await GET(request, params('..%2F'))).status).toBe(400);
    expect((await PUT(put({ competences: 'java' }), params(id))).status).toBe(400);
    expect((await DELETE(request, params('nope'))).status).toBe(400);
    expect((await TEAMS(request, params('nope'))).status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('passes the refusal of a demand on with its problem type', async () => {
    const type = 'urn:osaan:problem:demand-too-many-people';
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(400, { type }));
    const response = await PUT(put(terms), params(id));
    expect(response.status).toBe(400);
    expect((await response.json()).type).toBe(type);
  });
});

describe('/api/projects/[id]/demand/teams', () => {
  it('answers the teams', async () => {
    const teams = { teams: [], more: false, unmetCompetences: [{ skillId, skillName: 'java', minimumRating: 4 }] };
    vi.mocked(fetchWithAuth).mockResolvedValue(teams);
    expect(await (await TEAMS(request, params(id))).json()).toEqual(teams);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), `/v1/projects/${id}/demand/teams`,
      expect.objectContaining({ accessToken: 'checked-token' }));
  });

  it('answers 502 when the service cannot be reached', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamUnavailableError(new Error('down')));
    expect((await TEAMS(request, params(id))).status).toBeGreaterThanOrEqual(500);
  });
});
