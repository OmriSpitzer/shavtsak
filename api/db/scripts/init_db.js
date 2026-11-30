import mongoose from 'mongoose';
import { config } from '../../config.js';
import { insertSeeds } from './run_seed.js';
import { emptyDatabase } from './empty_db.js';

if (!config.mongodbUri) throw new Error('MONGODB_URI is not set');
await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 8000 });
try {
  await emptyDatabase();
  await insertSeeds();
} finally {
  await mongoose.disconnect();
}
