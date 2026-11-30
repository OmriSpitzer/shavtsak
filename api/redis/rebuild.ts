import { loadPublishedSchedule } from '../db/publishedSchedule.ts';
import { getRedis } from './connect.ts';
import { cachePublishedSchedule } from './schedule.ts';

export async function rebuildRedisIfEmpty(): Promise<void> {
  const size = await getRedis().dbSize();
  if (size > 0) return;
  await cachePublishedSchedule(await loadPublishedSchedule());
  console.log('Rebuilt Redis from MongoDB');
}
