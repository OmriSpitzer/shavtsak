import mongoose from 'mongoose';
import CONFIG from '../../config.js';
import { emptyDatabase } from './empty_db.js';
import { insertSeeds } from './run_seed.js';

function deploymentUri(uri) {
  const parsed = new URL(uri);
  parsed.pathname = '/deployment';
  return parsed.toString();
}

if (!CONFIG.mongodbUri) throw new Error('MONGODB_URI is not set');
const uri = deploymentUri(CONFIG.mongodbUri);
await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
try {
  console.log(`Initializing ${uri}`);
  await emptyDatabase();
  await insertSeeds();
} finally {
  await mongoose.disconnect();
}
