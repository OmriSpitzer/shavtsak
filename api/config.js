import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';

const CONFIG = {
  port: parseInt(process.env.PORT ?? '3000'),
  clientDir: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app/dist'),

  // flags
  isProduction: process.env.NODE_ENV === 'production',

  // MongoDB URI
  mongodbUri: process.env.MONGODB_URI,
  serverTimeout: parseInt(process.env.SERVER_TIMEOUT ?? '5000'),
  maxPoolSize: parseInt(process.env.MAX_POOL_SIZE ?? '10'),
};

export default CONFIG;