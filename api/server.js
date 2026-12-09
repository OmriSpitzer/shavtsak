import path from 'node:path';
import express from 'express';
import cors from 'cors';
import CONFIG from './config.js';
import { openConnection, shutdown } from './db/connect.ts';
import { sendError } from './globals.ts';
import userRoutes from './routes/userRoutes.tsx';
import scheduleRoutes from './routes/scheduleRoutes.tsx';
import missionRoutes from './routes/missionRoutes.tsx';
import qualificationRoutes from './routes/qualificationRoutes.tsx';
import rankRoutes from './routes/rankRoutes.tsx';

// Create the express app
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/users', userRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api/missions', missionRoutes);
app.use('/api/qualifications', qualificationRoutes);
app.use('/api/ranks', rankRoutes);

// Production mode
if (CONFIG.isProduction) {
  app.use(express.static(CONFIG.clientDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(CONFIG.clientDir, 'index.html'), (error) => {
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

let server;
try {
  console.log(" -"*100)
  console.log("Starting server...");

  // Check if MongoDB URI is set
  if (!CONFIG.mongodbUri) throw new Error('MONGODB_URI is not set');

  // Open MongoDB connection
  console.log("Connecting to MongoDB...");
  await openConnection(CONFIG.mongodbUri);
  console.log('Connected to MongoDB\n');

  // Start the HTTP server
  console.log("Starting HTTP server...");
  server = app.listen(CONFIG.port, () => {
    console.log(`Server is running on port ${CONFIG.port}`);
  });

  // Catch shutdown signals
  process.on('SIGINT', () => {
    void shutdown(server);
  });
  process.on('SIGTERM', () => {
    void shutdown(server);
  });
  console.log(" -"*100)
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
