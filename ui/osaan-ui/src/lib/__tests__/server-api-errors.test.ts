// @vitest-environment node
// What fetchWithAuth raises when a service does not answer 2xx: the status and the service's
// ProblemDetail for an answer, a different error for no answer at all.
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fetchWithAuth } from '@/lib/server-api';
import { UpstreamError, UpstreamUnavailableError } from '@/lib/upstream-errors';
import { server } from '@/test/mocks/server';

const SERVICE = 'http://service.test';

describe('fetchWithAuth', () => {
  it('raises an error carrying the status and the ProblemDetail of a failed call', async () => {
    const problem = { title: 'Not Found', status: 404, detail: 'No such competence' };
    server.use(
      http.delete(`${SERVICE}/v1/competences/x`, () =>
        HttpResponse.json(problem, { status: 404, headers: { 'Content-Type': 'application/problem+json' } })
      )
    );

    const error = await fetchWithAuth(SERVICE, '/v1/competences/x', { method: 'DELETE', accessToken: null }).catch(
      (e: unknown) => e
    );

    expect(error).toBeInstanceOf(UpstreamError);
    expect(error).toMatchObject({ status: 404, problem });
  });

  it('keeps the status of an answer that has no ProblemDetail body', async () => {
    server.use(http.get(`${SERVICE}/v1/skills`, () => new HttpResponse('<html>Bad Gateway</html>', { status: 502 })));

    await expect(fetchWithAuth(SERVICE, '/v1/skills', { accessToken: null })).rejects.toMatchObject({
      status: 502,
      problem: {},
    });
  });

  it('raises UpstreamUnavailableError when the service cannot be reached', async () => {
    server.use(http.get(`${SERVICE}/v1/skills`, () => HttpResponse.error()));

    await expect(fetchWithAuth(SERVICE, '/v1/skills', { accessToken: null })).rejects.toBeInstanceOf(
      UpstreamUnavailableError
    );
  });
});
