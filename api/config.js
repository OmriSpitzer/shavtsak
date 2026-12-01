import 'dotenv/config';

// Config object
const CONFIG = {
  port: process.env.PORT || 3000,
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  mongodbUri: process.env.MONGODB_URI || ''
};

// Export config
export default CONFIG;

