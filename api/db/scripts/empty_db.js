import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import CONFIG from '../../config.js';
import { alignSchemaIndexes } from './run_seed.js';

export async function emptyDatabase() {
  const database = mongoose.connection.db;
  if (!database) throw new Error('MongoDB is not connected');
  const collections = await database.listCollections().toArray();
  for (const collection of collections) {
    if (collection.name.startsWith('system.') || collection.name === 'assignments') continue;
    const result = await database.collection(collection.name).deleteMany({});
    console.log(`${collection.name}: ${result.deletedCount}`);
  }
  await alignSchemaIndexes();
}

function isDirectRun() {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(path.resolve(entry)).href;
}

if (isDirectRun()) {
  if (!CONFIG.mongodbUri) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(CONFIG.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  try {
    await emptyDatabase();
  } finally {
    await mongoose.disconnect();
  }
}
