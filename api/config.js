import 'dotenv/config';

// Config object
const CONFIG = {
  port: process.env.PORT || 3000,
  mongodbUri: process.env.MONGODB_URI || '',
};

// Export config
export default CONFIG;