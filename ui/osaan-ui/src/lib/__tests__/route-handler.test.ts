// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SignInRequiredError } from '@/lib/auth/errors';
import { handleRoute, validate } from '@/lib/route-handler';
import { UpstreamError, UpstreamUnavailableError } from '@/lib/upstream-errors';

const failWith = (error: unknown) =>
  handleRoute('testing', async () => {
    throw error;
  });

describe('handleRoute', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('returns what the route returns', async () => {
    const response = await handleRoute('testing', async () => NextResponse.json({ ok: true }, { status: 201 }));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('passes a service 4xx through with its status and title', async () => {
    const response = await failWith(
      new UpstreamError(409, { title: 'Conflict', status: 409, detail: 'The data conflicts with existing data' })
    );

    expect(response.status).toBe(409);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    expect(await response.json()).toMatchObject({ title: 'Conflict', status: 409 });
  });

  it('answers 401 when the service rejects the token, as it does when there is no session', async () => {
    const rejected = await failWith(new UpstreamError(401, { title: 'Unauthorized', status: 401 }));
    const noSession = await failWith(new SignInRequiredError());

    expect(rejected.status).toBe(401);
    expect(rejected.headers.get('content-type')).toContain('application/problem+json');
    expect(await rejected.json()).toEqual(await noSession.json());
  });

  it('answers 502 for a service 5xx, without a word of what the service said', async () => {
    const response = await failWith(
      new UpstreamError(500, { title: 'Internal Server Error', status: 500, detail: 'could not execute statement; SQL [insert into competence]' })
    );

    expect(response.status).toBe(502);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    expect(JSON.stringify(await response.json())).not.toContain('SQL');
  });

  it('answers a retryable 503 when a service cannot be reached', async () => {
    const response = await failWith(new UpstreamUnavailableError(new TypeError('fetch failed')));

    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('5');
    expect(response.headers.get('content-type')).toContain('application/problem+json');
  });

  it('answers 500 with a fixed text for any other error, and logs it', async () => {
    const response = await failWith(new Error('secret internal detail'));

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('secret');
    expect(console.error).toHaveBeenCalled();
  });

  it('answers 400 with the problem of each field when validate() rejects the input', async () => {
    const response = await handleRoute('testing', async () => {
      validate(z.object({ rating: z.number().min(1) }), { rating: 0 });
      return NextResponse.json({});
    });

    expect(response.status).toBe(400);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    expect(await response.json()).toMatchObject({
      title: 'Validation failed',
      status: 400,
      errors: { fieldErrors: { rating: expect.any(Array) } },
    });
  });
});
