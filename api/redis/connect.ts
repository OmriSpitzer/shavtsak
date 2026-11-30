import { createClient } from 'redis';

function createRedisClient(url: string) {
  return createClient({
    url,
    socket: {
      connectTimeout: 5000,
      reconnectStrategy: (retries: number) => {
        if (retries > 3) return new Error('Redis connection failed');
        return retries * 200;
      },
    },
  });
}

type RedisClient = ReturnType<typeof createRedisClient>;

let client: RedisClient | null = null;
let connecting: Promise<RedisClient> | null = null;

function openConnection(url: string): Promise<RedisClient> {
  if (client?.isOpen) return Promise.resolve(client);
  if (!connecting) {
    const next = createRedisClient(url);
    next.on('error', (error: unknown) => {
      if (!client?.isOpen) return;
      console.error(error instanceof Error ? error.message : error);
    });
    const pending = next.connect()
      .then(async () => {
        await next.ping();
        client = next;
        return next;
      })
      .catch((error: unknown) => {
        connecting = null;
        client = null;
        void next.disconnect();
        throw error;
      });
    connecting = pending;
  }
  return connecting;
}

export function getRedis(): RedisClient {
  if (!client?.isOpen) throw new Error('Redis is not connected');
  return client;
}

export async function pingRedis(): Promise<boolean> {
  try {
    return (await getRedis().ping()) === 'PONG';
  } catch {
    return false;
  }
}

export async function disconnectRedis(): Promise<void> {
  connecting = null;
  const current = client;
  client = null;
  if (!current?.isOpen) return;
  await current.quit();
}

export async function connectRedis(url: string | undefined): Promise<void> {
  try {
    if (!url) throw new Error('REDIS_URL is not set');
    await openConnection(url);
    console.log('Connected to Redis');
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
