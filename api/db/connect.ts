import mongoose from 'mongoose';
import './militaryRanks.ts';
import './qualifications.ts';
import type { Server } from 'node:http';

// MongoDB connection options
const options = {
  serverSelectionTimeoutMS: 5000,
  maxPoolSize: 10,
} as const;

// 
let mongooseConnection: Promise<typeof mongoose> | null = null;

// Open MongoDB connection
export const openConnection = (uri: string): Promise<typeof mongoose> => {
  // Check if already connected
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);

  // If not connected, connect
  if (!mongooseConnection) {
    mongoose.set('autoIndex', process.env.NODE_ENV !== 'production');
    mongooseConnection = mongoose.connect(uri, options).catch((error: unknown) => {
      mongooseConnection = null;
      throw error;
    });
  }

  return mongooseConnection;
}

// Shutdown the server
export const shutdown = async (httpServer: Server | undefined) => {
  // Close the HTTP server
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));

  // Disconnect from MongoDB
  mongooseConnection = null;
  mongoose.disconnect();

  // Exit the process
  process.exit(0);
}
