/**
 * The HTTP client of every generated API function (orval.config.ts: override.mutator).
 * Stage 1 placeholder: replaced with the ApiError-throwing client in stage 2.
 */
export async function customFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(new URL(path, window.location.origin), { ...init, credentials: 'include' });
  const text = await response.text();
  const body = text ? JSON.parse(text) : undefined;
  if (!response.ok) throw Object.assign(new Error(`API error: ${response.status}`), { status: response.status, body });
  return body as T;
}
export type ErrorType<E> = E & { status?: number };
export type BodyType<B> = B;
