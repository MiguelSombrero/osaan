import { describe, it, expect } from 'vitest';
import { http, HttpResponse } from 'msw/http';
import { server } from '@/test/mocks/server';
import { customFetch } from '../fetcher';
import { ApiError } from '../errors';

const failure = (path: string) =>
  customFetch(path).then(
    () => {
      throw new Error('expected a rejection');
    },
    (error: unknown) => error
  );

describe('customFetch', () => {
  it('calls the backend under /api and returns the parsed JSON body', async () => {
    server.use(http.get('*/api/v1/thing', () => HttpResponse.json({ ok: true })));

    await expect(customFetch('/v1/thing')).resolves.toEqual({ ok: true });
  });

  it('resolves an empty 204 to undefined', async () => {
    server.use(http.delete('*/api/v1/thing', () => new HttpResponse(null, { status: 204 })));

    await expect(customFetch('/v1/thing', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('rejects with the ProblemDetail of a problem+json response', async () => {
    const problem = {
      type: 'https://problems.osaan.fi/not-found',
      title: 'Not Found',
      status: 404,
    };
    server.use(
      http.get('*/api/v1/thing', () =>
        HttpResponse.json(problem, {
          status: 404,
          headers: { 'Content-Type': 'application/problem+json' },
        })
      )
    );

    const error = await failure('/v1/thing');
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).problem).toEqual(problem);
  });

  it('rejects with an ApiError when an error body claims JSON but is not', async () => {
    server.use(
      http.get(
        '*/api/v1/thing',
        () =>
          new HttpResponse('<html>Bad Gateway</html>', {
            status: 502,
            headers: { 'Content-Type': 'application/json' },
          })
      )
    );

    const error = await failure('/v1/thing');
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(502);
  });

  it('rejects with status 0 when the server cannot be reached', async () => {
    server.use(http.get('*/api/v1/thing', () => HttpResponse.error()));

    const error = await failure('/v1/thing');
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(0);
  });
});
