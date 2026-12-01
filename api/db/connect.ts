import mongoose from 'mongoose';
import './militaryRanks.ts';
import './qualifications.ts';
import type { Express } from 'express';
import type { Server } from 'node:http';
import { disconnectRedis } from '../redis/connect.ts';
import { stopAuthenticationRotation } from '../redis/session.ts';

// Globals
const options = {
  serverSelectionTimeoutMS: 5000,
  maxPoolSize: 10,
} as const;

// Mongo connection promise
let mongoConnection: Promise<typeof mongoose> | null = null;

// Server promise
let server: Server | undefined;

// Connect to database
export function openConnection(uri: string): Promise<typeof mongoose> {
  // Connection already open
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);

  // Connection not open
  if (!mongoConnection) {
    mongoose.set('autoIndex', process.env.NODE_ENV !== 'production');
    
    try{
      mongoConnection = mongoose.connect(uri, options);
    } catch (error: unknown) {
      mongoConnection = null;
      throw error;
    }
  }

  // Return connection promise
  return mongoConnection;
}

// Shutdown server
async function shutdown() {
  stopAuthenticationRotation();
  const httpServer = server;
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await disconnectDatabase();
  await disconnectRedis();

  process.exit(0);
}

// Start server and listen for shutdown signals
export async function startServer(app:Express, port: number): Promise<Server> {
  server = app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
    console.log('- '.repeat(50)+ '\n\n');
  });

  // Shutdown signals
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());

  return server;
}