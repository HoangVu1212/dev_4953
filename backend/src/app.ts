import express from 'express';
import mongoose from 'mongoose';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import swagger from 'swagger-ui-express';
import { env } from './config/env';
import { api, openapi } from './routes/registry';
import { errors, notFound, ok } from './shared/http';
import './modules/auth/auth.routes';
import './modules/users/user.routes';
import './modules/tools/tool.routes';
import './modules/cutting-parameters/cutting.routes';
import './modules/drawings/drawing.routes';
import './modules/production-stages/stage.routes';
import './modules/tool-sheets/sheet.routes';
import './modules/inventory/inventory.routes';
import './modules/dashboard/dashboard';
import './modules/settings/settings.routes';
import './modules/backups/backup';
import './modules/notifications/mail.routes';
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY) app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
      allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key'],
      exposedHeaders: ['Content-Disposition'],
    }),
  );
  app.use(express.json({ limit: '20mb' }), cookieParser());
  if (env.NODE_ENV !== 'test')
    app.use(
      rateLimit({
        windowMs: 60000,
        limit: 300,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (_req, res) =>
          res
            .status(429)
            .json({ success: false, message: 'Vui lòng thử lại sau', errorCode: 'RATE_LIMIT', errors: [] }),
      }),
    );
  app.get('/health', (_req, res) => {
    if (mongoose.connection.readyState !== 1)
      return res.status(503).json({
        success: false,
        message: 'Database chưa sẵn sàng',
        errorCode: 'DATABASE_UNAVAILABLE',
        errors: [],
      });
    return ok(res, { status: 'ok' });
  });
  app.get('/api-docs/openapi.json', (_req, res) => res.json(openapi()));
  app.use(
    '/api-docs',
    swagger.serve,
    swagger.setup(openapi(), { swaggerOptions: { persistAuthorization: false } }),
  );
  app.use('/api/v1', api);
  app.use(notFound, errors);
  return app;
}
