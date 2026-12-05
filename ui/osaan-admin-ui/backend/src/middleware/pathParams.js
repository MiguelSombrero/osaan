import { ValidationError } from '../utils/errors.js';

const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

// Express decodes %2F and %3F in a path parameter, so an unchecked value pasted
// into the downstream URL can climb out of its route (`..%2F..%2Factuator`).
// Use as `router.param('id', uuidParam)`: anything but a UUID is a 400
// problem+json before the downstream call.
export function uuidParam(req, _res, next, value, name) {
  if (typeof value === 'string' && UUID.test(value)) return next();
  next(new ValidationError(`Path parameter '${name}' must be a UUID`, req.originalUrl));
}
