import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { config } from '../../config.js';

export async function emptyDatabase() {
  const database = mongoose.connection.db;
  if (!database) throw new Error('MongoDB is not connected');
  const collections = await database.listCollections().toArray();
  for (const collection of collections) {
    if (collection.name.startsWith('system.')) continue;
    const result = await database.collection(collection.name).deleteMany({});
    console.log(`${collection.name}: ${result.deletedCount}`);
  }
}

function isDirectRun() {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(path.resolve(entry)).href;
}

if (isDirectRun()) {
  if (!config.mongodbUri) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  try {
    await emptyDatabase();
  } finally {
    await mongoose.disconnect();
  }
}
