import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { appConfig } from './config/env.js';
import { register } from './metrics.js';
import { adminMiddleware } from './middleware/admin.js';
import { authMiddleware, setupAuth } from './middleware/auth.js';
import { tokenMiddleware } from './middleware/token.js';
import loginRoutes from './routes/login.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLog } from './middleware/requestLog.js';
import { securityHeaders } from './middleware/securityHeaders.js';
import { proxy } from './services/proxyService.js';
import { AppError, NotFoundError } from './utils/errors.js';

export const app = express();
app.disable('x-powered-by');

const rateLimiter = rateLimit({
  windowMs: 60_000,
  limit: appConfig.adminApiRateLimit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator(req) {
    // The OIDC session already supplies the signed-in subject. Anonymous
    // callers share the transport peer's budget behind a gateway.
    const subject = req.oidc?.user?.sub;
    if (subject) return 'user:' + subject;
    return 'peer:' + ipKeyGenerator(req.socket.remoteAddress ?? 'unknown');
  },
  handler(req, res) {
    const problem = new AppError(
      429,
      'https://problems.osaan.fi/too-many-requests',
      'Too Many Requests',
      'Too many requests. Try again later.',
      req.originalUrl
    );
    res.status(problem.status).type('application/problem+json').json(problem.toProblemDetail());
  },
});

// Before anything that can answer, the sign-in middleware included
app.use(securityHeaders);
app.use(requestLog);

// setupAuth answers the OIDC callback itself, so its limiter comes first. No
// session is read yet, so the callback counts against the peer's budget.
app.use('/callback', rateLimiter);

setupAuth(app);

app.use('/api', rateLimiter);

app.use('/api', loginRoutes);

// Everything else under /api is for a signed-in admin
app.use('/api', authMiddleware, tokenMiddleware, adminMiddleware, proxy);

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

app.get('/metrics', async (_req, res) => {
  try {
    res.set('Content-Type', register.contentType);
    const metrics = await register.metrics();
    res.send(metrics);
  } catch (err) {
    console.error('[Metrics error]', err);
    res.status(500).end();
  }
});

// Express's own 404 would replace the Content-Security-Policy with its own
app.use((req, _res, next) => next(new NotFoundError('No such resource', req.originalUrl)));

app.use(errorHandler);
