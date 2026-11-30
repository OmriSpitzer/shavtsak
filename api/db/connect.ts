import mongoose from 'mongoose';
import './militaryRanks.ts';
import './qualifications.ts';
import type { Express } from 'express';
import type { Server } from 'node:http';
import { disconnectRedis } from '../redis/connect.ts';
import { stopAuthenticationRotation } from '../redis/session.ts';

const options = {
  serverSelectionTimeoutMS: 5000,
  maxPoolSize: 10,
} as const;

let connecting: Promise<typeof mongoose> | null = null;
let server: Server | undefined;

function openConnection(uri: string): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);
  if (!connecting) {
    mongoose.set('autoIndex', process.env.NODE_ENV !== 'production');
    connecting = mongoose.connect(uri, options).catch((error: unknown) => {
      connecting = null;
      throw error;
    });
  }
  return connecting;
}

export function disconnectDatabase(): Promise<void> {
  connecting = null;
  return mongoose.disconnect();
}

async function shutdown() {
  stopAuthenticationRotation();
  const httpServer = server;
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await disconnectDatabase();
  await disconnectRedis();
  process.exit(0);
}

export async function connectDatabase(
  uri: string | undefined,
  app: Express,
  port: number | string,
): Promise<void> {
  try {
    if (!uri) throw new Error('MONGODB_URI is not set');
    await openConnection(uri);
    console.log('Connected to MongoDB');
    server = app.listen(port, () => {
      console.log(`Server is running on port ${port}`);
    });
    process.on('SIGINT', () => {
      void shutdown();
    });
    process.on('SIGTERM', () => {
      void shutdown();
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
