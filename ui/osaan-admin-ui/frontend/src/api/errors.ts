export interface ProblemDetail {
  type?: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
}

/** Every failed API call rejects with this; ApiErrorAlert turns it into a localized alert. */
export class ApiError extends Error {
  public readonly problem: ProblemDetail;
  public readonly status: number;

  constructor(problem: ProblemDetail) {
    super(problem.title);
    this.name = 'ApiError';
    this.problem = problem;
    this.status = problem.status;
  }

  get isServerError(): boolean {
    return this.status >= 500;
  }
}

function isProblemDetail(body: unknown): body is ProblemDetail {
  return typeof body === 'object' && body !== null && 'title' in body && 'status' in body;
}

/** The error of a response that is not 2xx: its ProblemDetail, or one made from the status. */
export function responseError(status: number, body: unknown): ApiError {
  if (isProblemDetail(body)) return new ApiError(body);
  return new ApiError({
    title: 'Request Failed',
    status,
    detail: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

export function networkError(): ApiError {
  return new ApiError({
    title: 'Network Error',
    status: 0,
    detail: 'Unable to connect to the server. Please check your internet connection.',
  });
}

/** Retry a failed query up to three times, but never on a 4xx: the same request fails again. */
export function retryUnlessClientError(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 3;
}
