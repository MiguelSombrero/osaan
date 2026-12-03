import { redirectToSignIn } from '@/lib/auth/redirect';

/** A non-2xx answer from the Next.js API: the status and the body the BFF sent. */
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
    const errorData = await response.json().catch(() => ({}));
    throw new ApiError(
      errorData.message || `API error: ${response.statusText}`,
      response.status,
      errorData
    );
  }

  if (response.status === 204) return undefined as T;
  return response.json();
}

export type ErrorType<E> = ApiError<E>;
export type BodyType<B> = B;
