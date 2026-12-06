import type { z } from 'zod';
import { validate } from '../route-handler';

/**
 * Validates a route's path parameters before they go into an upstream URL.
 * Next decodes `%2F` and `%3F` in a dynamic segment, so an unchecked value can
 * climb out of its route (`..%2F..%2Fv1%2F…`) and reach any path on the
 * service. An invalid value fails the request with the 400 `handleRoute`
 * answers, the same as an invalid request body.
 */
export function parsePathParams<T extends z.ZodType>(schema: T, params: unknown): z.output<T> {
  return validate(schema, params);
}
