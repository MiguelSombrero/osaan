import { ApiError, networkError, responseError } from './errors';

/**
 * The HTTP client of every generated API function (orval.config.ts: override.mutator).
 * Calls the admin backend under /api with fetch, returns the parsed body of a 2xx
 * response and rejects with an ApiError otherwise.
 */
export async function customFetch<T>(path: string, init?: RequestInit): Promise<T> {
  // Resolved against the page, so it also works in Node, whose fetch needs an absolute URL.
  const url = new URL(`/api${path}`, window.location.origin);

  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    // A cancelled query rejects with AbortError; TanStack Query expects it as it is.
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw networkError();
  }

  const body = await readBody(response);
  if (!response.ok) throw responseError(response.status, body);
  return body as T;
}

// The specs declare every body as JSON or problem+json, and a 204 as empty.
async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    // e.g. a proxy's HTML error page: keep the text, so an error stays an ApiError
    return text;
  }
}

/**
 * The error type of every generated hook. Orval passes the spec's error schema
 * (ProblemDetail), which this replaces: customFetch rejects with an ApiError, whose
 * `problem` is that ProblemDetail.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Orval's mutator contract
export type ErrorType<_Error> = ApiError;

/** The request body type of every generated mutation. */
export type BodyType<Body> = Body;
