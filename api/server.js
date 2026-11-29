import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { connectDatabase } from './db/connect.ts';
import { sendError } from './globals.ts';
import userRoutes from './routes/userRoutes.tsx';
import scheduleRoutes from './routes/scheduleRoutes.tsx';

const app = express();

app.use(cors());
app.use(express.json());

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

await connectDatabase(config.mongodbUri, app, config.port);
