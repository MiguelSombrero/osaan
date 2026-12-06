import { describe, expect, it } from 'vitest';
import { ApiError, shouldRetryQuery } from '../fetcher';

describe('shouldRetryQuery', () => {
  it.each([400, 401, 403, 404, 409])('does not retry a %i: asking again gets the same answer', (status) => {
    expect(shouldRetryQuery(0, new ApiError('failed', status))).toBe(false);
  });

  it.each([500, 502, 503])('retries a %i, up to three times', (status) => {
    const error = new ApiError('failed', status);

    expect(shouldRetryQuery(0, error)).toBe(true);
    expect(shouldRetryQuery(2, error)).toBe(true);
    expect(shouldRetryQuery(3, error)).toBe(false);
  });

  it('retries when the request got no answer at all', () => {
    expect(shouldRetryQuery(0, new TypeError('Failed to fetch'))).toBe(true);
  });
});
