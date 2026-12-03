import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';

const CONFIG = {
  port: process.env.PORT || 3000,
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  clientDir: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app/dist'),

  // flags
  isProduction: process.env.NODE_ENV === 'production',
};

export default CONFIG;