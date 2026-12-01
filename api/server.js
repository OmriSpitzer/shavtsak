import express from 'express';
import cors from 'cors';
import CONFIG from './config.js';
import { openConnection, startServer } from './db/connect.ts';
import { sendError } from './globals.ts';
import userRoutes from './routes/userRoutes.tsx';
import scheduleRoutes from './routes/scheduleRoutes.tsx';

// App constructor
const app = express();
app.use(express.json());

// Cors injection
app.use(cors());

// Routes
app.use('/users', userRoutes);
app.use('/schedule', scheduleRoutes);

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
  sendError(res, 500, 'internal_error', 'אירעה שגיאה. נסו שוב');
});

// Connect to db
let server;
try {
  console.log('- '.repeat(50));
  console.log('Starting server...');
  // mongodb uri check
  if (!CONFIG.mongodbUri) throw new Error('MONGODB_URI is not set');

  // open connection to db
  await openConnection(CONFIG.mongodbUri);
  console.log('Connected to MongoDB');

  // start server
  server = await startServer(app, CONFIG.port);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}