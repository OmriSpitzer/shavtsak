import { Router } from 'express';
import mongoose from 'mongoose';
import { pingRedis } from '../redis/connect.ts';

type HealthState = 'ok' | 'error';

async function pingMongo(): Promise<HealthState> {
  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) return 'error';
    await mongoose.connection.db.command({ ping: 1 });
    return 'ok';
  } catch {
    return 'error';
  }
}

const router = Router();

router.get('/health', async (_req, res) => {
  const [mongodb, redisHealthy] = await Promise.all([pingMongo(), pingRedis()]);
  const redis: HealthState = redisHealthy ? 'ok' : 'error';
  const body = { api: 'ok' as const, mongodb, redis };
  res.status(mongodb === 'ok' && redis === 'ok' ? 200 : 503).json(body);
});

export default router;
