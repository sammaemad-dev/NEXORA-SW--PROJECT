import 'express-async-errors';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config.js';
import { query } from './db.js';
import authRoutes from './routes/auth.js';
import roomRoutes from './routes/rooms.js';
import deviceRoutes from './routes/device.js';
import energyRoutes from './routes/energy.js';
import analyticsRoutes from './routes/analytics.js';
import alertRoutes from './routes/alerts.js';
import scheduleRoutes from './routes/schedules.js';
import settingsRoutes from './routes/settings.js';
import publicRoutes from './routes/public.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '100kb' }));
  app.use(express.text({ type: 'text/csv', limit: '500kb' }));

  app.get('/api/health', async (_req, res) => {
    let db = false;
    try { await query('SELECT 1'); db = true; } catch { /* reported below */ }
    res.status(db ? 200 : 503).json({ ok: db, db, time: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/rooms', roomRoutes);
  app.use('/api/energy', energyRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/alerts', alertRoutes);
  app.use('/api/schedules', scheduleRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api', deviceRoutes); // POST /api/ingest, GET /api/device/config

  app.use((_req, res) => res.status(404).json({ error: 'not_found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.code === '23503') return res.status(400).json({ error: 'invalid_reference' });
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  });
  return app;
}
