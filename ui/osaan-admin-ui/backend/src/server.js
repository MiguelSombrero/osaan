import express from 'express';
import { register } from './metrics.js';
import { adminMiddleware } from './middleware/admin.js';
import { authMiddleware, setupAuth } from './middleware/auth.js';
import { tokenMiddleware } from './middleware/token.js';
import loginRoutes from './routes/login.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLog } from './middleware/requestLog.js';
import { proxy } from './services/proxyService.js';

export const app = express();

app.use(requestLog);

setupAuth(app);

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

app.use(errorHandler);
