import { redirectToSignIn } from '@/lib/auth/redirect';

/** A non-2xx answer from the Next.js API: the status and the ProblemDetail the BFF sent. */
export class ApiError<E = unknown> extends Error {
  constructor(
    message: string,
    public status: number,
    public data?: E
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * The HTTP client of every generated API function (orval.config.ts: override.mutator).
 * Authentication is handled server-side through the session cookie, so the browser only
 * has to send it; a 401 means the session has ended and sends the browser to sign in.
 */
export async function customFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(new URL(url, window.location.origin), {
    ...init,
    credentials: 'include',
  });

  if (!response.ok) {
    if (response.status === 401) redirectToSignIn();
    const problem = (await response.json().catch(() => null)) ?? {};
    throw new ApiError(`API error ${response.status}: ${problem.title ?? response.statusText}`, response.status, problem);
  }

  if (response.status === 204) return undefined as T;
  return response.json();
}

export type ErrorType<E> = ApiError<E>;
export type BodyType<B> = B;

/**
 * Query retry policy: a 4xx gets the same answer again, so it is shown at once; a 5xx or no answer
 * at all (503 included) is retried, three times.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status < 500) return false;
  return failureCount < 3;
}
