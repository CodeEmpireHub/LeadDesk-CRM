import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import authRoutes from './modules/auth/auth.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import { team as teamController } from './modules/users/users.controller.js';
import leadsRoutes from './modules/leads/leads.routes.js';
import notesRoutes from './modules/notes/notes.routes.js';
import activityRoutes from './modules/activity/activity.routes.js';
import { dealsRouter, leadDealsRouter } from './modules/deals/deals.routes.js';
import customersRoutes from './modules/customers/customers.routes.js';
import tasksRoutes from './modules/tasks/tasks.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const clientDist = path.resolve(serverRoot, '../client/dist');

// Express app factory (exported without a listener so tests can use Supertest).
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet(env.isProduction ? {} : { contentSecurityPolicy: false }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Same-origin by default. Separate-origin dev uses the Vite proxy, so
  // credentialed CORS is only enabled for the explicitly configured origin.
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || origin === env.clientOrigin) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
    })
  );

  const api = express.Router();
  api.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'leaddesk-api', timestamp: new Date().toISOString() });
  });
  api.use('/auth', authRoutes);
  api.use('/users', usersRoutes);
  // Spec-compatible alias: GET /team (same handler as /users/team).
  api.get('/team', requireAuth, requireRole('ADMIN', 'MANAGER'), teamController);
  api.use('/leads', leadsRoutes, notesRoutes, activityRoutes, leadDealsRouter);
  api.use('/deals', dealsRouter);
  api.use('/customers', customersRoutes);
  api.use('/tasks', tasksRoutes);
  api.use('/dashboard', dashboardRoutes);
  api.use('/reports', dashboardRoutes);

  app.use('/api/v1', api);
  app.use('/api', notFoundHandler);

  // In production the API serves the compiled SPA from the same origin,
  // which keeps HttpOnly-cookie + CSRF behaviour simple and secure.
  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist));
    // SPA fallback (Express 5 removed the bare '*' route pattern).
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

export default createApp;
