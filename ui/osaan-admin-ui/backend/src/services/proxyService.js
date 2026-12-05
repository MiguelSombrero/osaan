import { pipeline } from 'node:stream/promises';
import { appConfig, isKeycloakEnabled } from '../config/env.js';
import { NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const routes = [
  { prefix: '/v1/skills', target: appConfig.targetApi },
  { prefix: '/v1/admin/skills', target: appConfig.targetApi, uuidMember: true },
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validatePath(path, route, req) {
  // Check decoded segments before constructing a URL. Upstream URL parsers can
  // otherwise interpret encoded separators and dot segments as path structure.
  let segments;
  try {
    segments = path.slice(route.prefix.length).split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    throw new ValidationError('Invalid path parameter', req.originalUrl);
  }
  if (segments.some(segment => !/^[\w.~-]+$/.test(segment) || segment === '.' || segment === '..')) {
    throw new ValidationError('Invalid path parameter', req.originalUrl);
  }

  if (route.uuidMember && req.method === 'DELETE' && segments.length > 0) {
    if (segments.length !== 1 || !UUID.test(segments[0])) {
      throw new ValidationError("Path parameter 'id' must be a UUID", req.originalUrl);
    }
  }
}

export async function proxy(req, res) {
  const path = req.url.split('?', 1)[0];
  const route = routes.find(({ prefix }) => path === prefix || path.startsWith(prefix + '/'));
  if (!route) throw new NotFoundError('No such resource', req.originalUrl);
  validatePath(path, route, req);

  const headers = new Headers();
  for (const header of ['content-type', 'content-encoding']) {
    const value = req.get(header);
    if (value) headers.set(header, value);
  }

  const accessToken = req.oidc?.accessToken;
  if (isKeycloakEnabled && accessToken?.access_token) {
    headers.set(
      'authorization',
      (accessToken.token_type || 'Bearer') + ' ' + accessToken.access_token
    );
  }

  const hasBody =
    req.method !== 'GET' &&
    req.method !== 'HEAD' &&
    (Number(req.get('content-length')) > 0 || req.get('transfer-encoding') !== undefined);
  const target = new URL(route.target.replace(/\/+$/, '') + req.url);
  const disconnected = new AbortController();
  const onClose = () => disconnected.abort();
  res.once('close', onClose);

  try {
    let upstream;
    try {
      upstream = await fetch(target, {
        method: req.method,
        headers,
        ...(hasBody && { body: req, duplex: 'half' }),
        redirect: 'manual',
        signal: AbortSignal.any([AbortSignal.timeout(30_000), disconnected.signal]),
      });
    } catch (error) {
      if (disconnected.signal.aborted) return;
      const detail =
        error.name === 'TimeoutError'
          ? 'Downstream service timed out'
          : 'Downstream service is unavailable';
      throw new ServiceUnavailableError(detail, req.originalUrl);
    }

    res.status(upstream.status);
    for (const header of ['content-type', 'location']) {
      const value = upstream.headers.get(header);
      if (value !== null) res.setHeader(header, value);
    }
    if (upstream.body) await pipeline(upstream.body, res);
    else res.end();
  } finally {
    res.off('close', onClose);
  }
}
