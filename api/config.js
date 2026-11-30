import 'dotenv/config';

const user = encodeURIComponent(process.env.DB_USER ?? '');
const pass = encodeURIComponent(process.env.DB_PASS ?? '');
const mongodbUri = (process.env.MONGODB_URI ?? '')
  .replaceAll('{DB_USER}', user)
  .replaceAll('{DB_PASS}', pass);

export const config = {
  port: process.env.PORT || 3000,
  mongodbUri,
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
};