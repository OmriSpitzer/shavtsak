import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { connectDatabase } from './db/connect.ts';
import { connectRedis } from './redis/connect.ts';
import { startAuthenticationRotation } from './redis/session.ts';
import { sendError } from './globals.ts';
import userRoutes from './routes/userRoutes.tsx';
import scheduleRoutes from './routes/scheduleRoutes.tsx';
import jobRoutes from './routes/jobRoutes.tsx';

const app = express();
const clientDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app/dist');
const serveClient = process.env.NODE_ENV === 'production';

app.use(cors());
app.use(express.json());

// Routes. The Vite dev server strips /api, so local requests arrive without it.
app.use('/api/users', userRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api/jobs', jobRoutes);
if (!serveClient) {
  app.use('/users', userRoutes);
  app.use('/schedule', scheduleRoutes);
  app.use('/jobs', jobRoutes);
}

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

if (serveClient) {
  app.use(express.static(clientDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    if (req.path.startsWith('/api/') || req.path === '/health') {
      next();
      return;
    }
    res.sendFile(path.join(clientDir, 'index.html'), (error) => {
      if (error) next();
    });
  });
}

// Error handling
app.use((_req, res) => {
  sendError(res, 404, 'not_found', 'הנתיב לא נמצא');
});
app.use((error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof SyntaxError && error.status === 400) {
    sendError(res, 400, 'invalid_json', 'הבקשה אינה תקינה');
    return;
  }
  console.error(error instanceof Error ? error.stack : error);
  sendError(res, 500, 'internal_error', 'אירעה שגיאה. נסו שוב');
});

await connectRedis(config.redisUrl);
startAuthenticationRotation();
await connectDatabase(config.mongodbUri, app, config.port);
