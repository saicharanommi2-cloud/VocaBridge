import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';

// Auto-load local .env (Node 24 built-in, no extra package needed)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
for (const envCandidate of [
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../../.env'),
]) {
  if (fs.existsSync(envCandidate) && typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile(envCandidate);
    } catch {
      // ignore malformed lines
    }
  }
}

import { getDbPath } from './db.js';
import { loadSavedAlertConfig } from './config.js';
loadSavedAlertConfig();
import authRoutes from './routes/auth.routes.js';
import profileRoutes from './routes/profile.routes.js';
import syncRoutes from './routes/sync.routes.js';
import emergencyRoutes from './routes/emergency.routes.js';
import aiRoutes from './routes/ai.routes.js';
import qrRoutes from './routes/qr.routes.js';

const PORT = Number(process.env.PORT || 4000);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const allowedOrigins = CLIENT_ORIGIN.split(',').map((o) => o.trim().replace(/\/$/, ''));

const app = express();
if (process.env.VERCEL) {
  app.set('trust proxy', 1);
}

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin(origin, cb) {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        origin.startsWith('http://localhost:') ||
        origin.startsWith('http://127.0.0.1:') ||
        (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) ||
        (process.env.VERCEL_PROJECT_PRODUCTION_URL &&
          origin === `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)
      ) {
        return cb(null, true);
      }
      return cb(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '5mb' }));

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait a moment and try again.' },
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'VocaBridge AAC API',
    database: 'SQLite (node:sqlite)',
    dbReady: true,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/profiles', profileRoutes);
app.use('/api/sync', syncRoutes);
app.use('/api/emergency', emergencyRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/qr', qrRoutes);

// Generic error handler
app.use((err, _req, res, _next) => {
  console.error('[VocaBridge API Error]', err.message);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error.' });
});

const HOST = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
if (!process.env.VERCEL) {
  app.listen(PORT, HOST, () => {
    console.log(`VocaBridge API listening on http://${HOST}:${PORT}`);
    console.log(`SQLite database: ${getDbPath()}`);
  });
}

export default app;
