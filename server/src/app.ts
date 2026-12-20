import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config, IS_PROD, SERVER_ROOT } from './config.js';
import { attachUser } from './middleware/auth.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/auth.routes.js';
import { dashboardRouter } from './routes/dashboard.routes.js';
import { invitationsRouter } from './routes/invitations.routes.js';
import { publicRouter } from './routes/public.routes.js';
import { scanRouter } from './routes/scan.routes.js';
import { usersRouter } from './routes/users.routes.js';
import { visitorsRouter } from './routes/visitors.routes.js';

export function createApp() {
  const app = express();

  // Behind a single reverse proxy in production; keeps rate limiting accurate.
  app.set('trust proxy', IS_PROD ? 1 : false);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: IS_PROD
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", 'data:', 'blob:'],
              mediaSrc: ["'self'", 'blob:'],
              connectSrc: ["'self'"],
              objectSrc: ["'none'"],
              frameAncestors: ["'none'"],
            },
          }
        : false,
      crossOriginEmbedderPolicy: false,
      // The scanner needs the camera in a same-origin context.
      crossOriginOpenerPolicy: { policy: 'same-origin' },
    }),
  );

  app.use(
    cors({
      origin: config.clientOrigin,
      credentials: true, // required for the HttpOnly session cookie
    }),
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));
  app.use(cookieParser());

  if (!IS_PROD) {
    app.use((req, _res, next) => {
      console.log(`[api] ${req.method} ${req.originalUrl}`);
      next();
    });
  }

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'qr-visitor-portal-api', time: new Date().toISOString() });
  });

  // Session hydration runs before CSRF so logout can still identify the actor.
  app.use(attachUser);
  app.use(csrfProtection);

  app.use('/api/auth', authRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/invitations', invitationsRouter);
  app.use('/api/scan', scanRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/visitors', visitorsRouter);
  app.use('/api/users', usersRouter);

  app.use('/api', notFoundHandler);

  // In production the API also serves the compiled SPA, so one origin (and one
  // HTTPS certificate) covers the whole portal.
  const clientDist = path.resolve(SERVER_ROOT, '..', 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);

  return app;
}
