/** What a service puts in the body of a failed answer (RFC 9457); every field may be missing. */
export interface ProblemBody {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  [key: string]: unknown;
}

/** A service answered, and not with 2xx: its status and the ProblemDetail it sent, if any. */
export class UpstreamError extends Error {
  constructor(
    public readonly status: number,
    public readonly problem: ProblemBody = {}
  ) {
    super(`Service answered ${status}${problem.title ? `: ${problem.title}` : ''}`);
    this.name = 'UpstreamError';
  }
}

/** A service did not answer: it could not be reached, the connection broke, or it took too long. */
export class UpstreamUnavailableError extends Error {
  constructor(cause: unknown) {
    super('Service unavailable', { cause });
    this.name = 'UpstreamUnavailableError';
  }
}
