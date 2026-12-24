import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/server-api', () => ({
  fetchWithAuth: vi.fn(),
}));

import { fetchWithAuth } from '@/lib/server-api';
import { GET, POST } from '../route';
import { GET as getByName } from '../by-name/route';

function getRequest(query: string) {
  return new NextRequest(`http://localhost/api/skills${query}`);
}

describe('GET /api/skills', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
  });

  it('accepts an empty query (all params optional)', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue({ skills: [] });
    const response = await GET(getRequest(''));
    expect(response.status).toBe(200);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/skills', expect.anything());
  });

  it('returns 400 for a negative page', async () => {
    const response = await GET(getRequest('?page=-1'));
    expect(response.status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('forwards every sort criterion and only the params it was given', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue({ skills: [] });
    await GET(getRequest('?sort=name,ASC&sort=id,DESC'));
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String),
      '/v1/skills?sort=name%2CASC&sort=id%2CDESC',
      expect.anything()
    );
  });

  it('forwards valid params', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue({ skills: [] });
    const response = await GET(getRequest('?query=Rust&page=1&size=10'));
    expect(response.status).toBe(200);
    expect(fetchWithAuth).toHaveBeenCalledWith(
      expect.any(String),
      expect.stringContaining('query=Rust'),
      expect.anything()
    );
  });
});

describe('POST /api/skills', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
  });

  const post = (body: unknown) =>
    POST(new NextRequest('http://localhost/api/skills', { method: 'POST', body: JSON.stringify(body) }));

  it('sends the service the trimmed name and nothing else the browser sent', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue({ name: 'elm' });

    const response = await post({ name: ' elm ', source: 'ADMIN', approved: true });

    expect(response.status).toBe(201);
    const [, path, options] = vi.mocked(fetchWithAuth).mock.calls[0];
    expect(path).toBe('/v1/skills');
    expect(JSON.parse(options!.body as string)).toEqual({ name: 'elm' });
  });

  it('returns 400 for a blank name', async () => {
    const response = await post({ name: '  ' });

    expect(response.status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });
});

describe('GET /api/skills/by-name', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
  });

  it('asks the service for the name', async () => {
    vi.mocked(fetchWithAuth).mockResolvedValue({ name: 'c#' });

    const response = await getByName(new NextRequest('http://localhost/api/skills/by-name?name=c%23'));

    expect(response.status).toBe(200);
    expect(fetchWithAuth).toHaveBeenCalledWith(expect.any(String), '/v1/skills/by-name?name=c%23', expect.anything());
  });

  it('returns 400 without a name', async () => {
    const response = await getByName(new NextRequest('http://localhost/api/skills/by-name'));

    expect(response.status).toBe(400);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });
});
