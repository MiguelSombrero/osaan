import { NextResponse } from 'next/server';
import { z } from 'zod';

/**
 * Validates a route's path parameters before they go into an upstream URL.
 * Next decodes `%2F` and `%3F` in a dynamic segment, so an unchecked value can
 * climb out of its route (`..%2F..%2Fv1%2F…`) and reach any path on the
 * service. An invalid value is a 400 the handler returns as it is, with the
 * same body as an invalid request body.
 */
export function parsePathParams<T extends z.ZodType>(
  schema: T,
  params: unknown
): { data: z.output<T> } | { response: NextResponse } {
  const parsed = schema.safeParse(params);
  if (parsed.success) return { data: parsed.data };
  return {
    response: NextResponse.json(
      { error: 'Validation failed', details: z.flattenError(parsed.error) },
      { status: 400 }
    ),
  };
}
