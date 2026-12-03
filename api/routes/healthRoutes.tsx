import { Router } from 'express';
import mongoose from 'mongoose';
import type { HealthState, HealthResponse } from '../../shared/systemTypes.tsx';

// Ping MongoDB
async function pingMongo(): Promise<HealthState> {
  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) return 'error';
    await mongoose.connection.db.command({ ping: 1 });
    return 'ok';
  } catch {
    return 'error';
  }
}

// Ping Redis
async function pingRedis(): Promise<HealthState> {
  // TODO: ping redis

  return 'ok';
}

// Health router
const router = Router();

// Get health status
router.get('/health', async (_req, res) => {
  const [mongodb, redis] = await Promise.all([pingMongo(), pingRedis()]);

  // Build health response
  const health: HealthResponse = {
    api: mongodb === 'ok' && redis === 'ok' ? 'ok' : 'error',
    connections: { mongodb, redis },
  };

  // Send health response
  res.status(health.api === 'ok' ? 200 : 503).json(health);
});

export default router;
