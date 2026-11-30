import type { ScheduleData } from '../../shared/systemTypes.tsx';
import { getRedis } from './connect.ts';

const PUBLISHED_KEY = 'schedule:published';
const LOCK_KEY = 'schedule:lock';

// A crashed run releases the lock when this expires.
const SCHEDULE_LOCK_TTL_SECONDS = 120;

const RELEASE_LOCK = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

function isScheduleData(value: unknown): value is ScheduleData {
  if (!value || typeof value !== 'object') return false;
  const data = value as ScheduleData;
  return Array.isArray(data.slots)
    && !!data.impact
    && typeof data.impact.jobCount === 'number'
    && typeof data.impact.mean === 'number'
    && typeof data.impact.weight === 'number'
    && typeof data.impact.gap === 'number';
}

export async function readCachedSchedule(): Promise<ScheduleData | null> {
  const raw = await getRedis().get(PUBLISHED_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isScheduleData(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function cachePublishedSchedule(schedule: ScheduleData): Promise<void> {
  await getRedis().set(PUBLISHED_KEY, JSON.stringify(schedule));
}

export async function clearPublishedSchedule(): Promise<void> {
  await getRedis().del(PUBLISHED_KEY);
}

export async function withScheduleLock(work: () => Promise<void>): Promise<boolean> {
  const redis = getRedis();
  const token = crypto.randomUUID();
  const acquired = await redis.set(LOCK_KEY, token, {
    condition: 'NX',
    expiration: { type: 'EX', value: SCHEDULE_LOCK_TTL_SECONDS },
  });
  if (acquired !== 'OK') return false;

  try {
    await work();
    return true;
  } finally {
    try {
      await redis.eval(RELEASE_LOCK, {
        keys: [LOCK_KEY],
        arguments: [token],
      });
    } catch (error: unknown) {
      console.error(error instanceof Error ? error.message : error);
    }
  }
}
