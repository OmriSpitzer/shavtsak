import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';

const CONFIG = {
  port: process.env.PORT || 3000,

  clientDir: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app/dist'),

  // flags
  isProduction: process.env.NODE_ENV === 'production',

  // MongoDB URI
  mongodbUri: process.env.MONGODB_URI
};

export default CONFIG;