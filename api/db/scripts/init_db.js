import mongoose from 'mongoose';
import CONFIG from '../../config.js';
import { Assignments } from '../index.ts';
import { insertSeeds } from './run_seed.js';
import { emptyDatabase } from './empty_db.js';

if (!CONFIG.mongodbUri) throw new Error('MONGODB_URI is not set');
await mongoose.connect(CONFIG.mongodbUri, { serverSelectionTimeoutMS: 8000 });
try {
  await emptyDatabase();
  const removed = await Assignments.deleteMany({});
  console.log(`assignments: ${removed.deletedCount}`);
  await insertSeeds();
} finally {
  await mongoose.disconnect();
}
