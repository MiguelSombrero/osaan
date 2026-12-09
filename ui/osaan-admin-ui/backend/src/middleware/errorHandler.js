import { AppError } from '../utils/errors.js';

export function errorHandler(err, req, res, next) {
  if (res.headersSent || res.destroyed) return next(err);
  console.error('[Error]', err);

  // If it's our custom AppError, use its ProblemDetail
  if (err instanceof AppError) {
    if (err.retryAfter) res.set('Retry-After', String(err.retryAfter));
    // The session store fails outside any route, so it cannot name the path
    return res
      .status(err.status)
      .type('application/problem+json')
      .json({ ...err.toProblemDetail(), instance: err.instance ?? req.originalUrl });
  }

  // OIDC/Auth errors
  if (err.statusCode === 401 || err.status === 401) {
    return res
      .status(401)
      .type('application/problem+json')
      .json({
        type: 'https://problems.osaan.fi/unauthorized',
        title: 'Unauthorized',
        status: 401,
        detail: err.message || 'Authentication required',
        instance: req.originalUrl,
      });
  }

  // Unknown errors - don't leak internal details
  const status = err.status || err.statusCode || 500;
  return res
    .status(status)
    .type('application/problem+json')
    .json({
      type: 'about:blank',
      title: status === 500 ? 'Internal Server Error' : 'Error',
      status,
      detail: process.env.NODE_ENV === 'development' ? err.message : 'An unexpected error occurred',
      instance: req.originalUrl,
    });
}
