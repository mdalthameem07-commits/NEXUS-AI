/**
 * Express application configuration: CORS for cross-origin static-host + API-host
 * deployment, JSON body parsing, API route mounts, and error handling.
 */
import express from 'express';
import cors from 'cors';
import env from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { securityHeaders } from './middleware/securityHeaders.js';
import authRoutes from './routes/auth.routes.js';
import ticketRoutes from './routes/ticket.routes.js';
import toolsRoutes from './routes/tools.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import kbRoutes from './routes/kb.routes.js';
import userRoutes from './routes/user.routes.js';
import departmentRoutes from './routes/department.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import powerbiRoutes from './routes/powerbi.routes.js';
import aiRoutes from './routes/ai.routes.js';
import notificationsRoutes from './routes/notifications.routes.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeaders);

// Configure CORS for separate frontend static host (Netlify/Vercel) and API host (Render)
app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / server-to-server / Vite dev proxy requests without Origin header
      if (!origin) {
        return callback(null, true);
      }
      const normalized = origin.replace(/\/$/, '');
      if (env.allowedOrigins.includes('*') || env.allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Health endpoint used by Render health checks and local asset diagnostics
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'nexus-ai-helpdesk-api',
    timestamp: new Date().toISOString(),
  });
});

// Core REST API routes
app.use('/api/auth', authRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/tools', toolsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/kb', kbRoutes);
app.use('/api/users', userRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/integrations/powerbi', powerbiRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/notifications', notificationsRoutes);

// 404 fallback for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use(errorHandler);

export default app;
