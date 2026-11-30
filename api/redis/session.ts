import type { UserType } from '../../shared/systemTypes.tsx';
import { getRedis } from './connect.ts';

const USER_PREFIX = 'session:u:';
const MEMBER_PREFIX = 'session:m:';

// A new id is issued on this interval. The previous id stays valid until the next rotation.
const AUTHENTICATION_ROTATE_MS = 15 * 60 * 1000;
const ROTATION_CHECK_MS = 60 * 1000;

export type SessionUser = {
  name: string
  type: UserType
  uId: string
  mId: string
};

export type StoredSession = SessionUser & {
  currentAuthenticationId: string
  previousAuthenticationId: string | null
  authenticationIssuedAt: number
};

let tail: Promise<void> = Promise.resolve();
let rotationTimer: ReturnType<typeof setInterval> | null = null;

function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const run = tail.then(work, work);
  tail = run.then(() => undefined, () => undefined);
  return run;
}

function userKey(uId: string): string {
  return `${USER_PREFIX}${uId}`;
}

function memberKey(mId: string): string {
  return `${MEMBER_PREFIX}${mId}`;
}

function isUserType(value: number): value is UserType {
  return value === 1 || value === 2 || value === 3;
}

function parseSession(raw: string): StoredSession | null {
  try {
    const value = JSON.parse(raw) as StoredSession;
    if (!value || typeof value !== 'object') return null;
    if (typeof value.name !== 'string' || typeof value.uId !== 'string' || typeof value.mId !== 'string') return null;
    if (!isUserType(value.type)) return null;
    if (typeof value.currentAuthenticationId !== 'string') return null;
    if (value.previousAuthenticationId !== null && typeof value.previousAuthenticationId !== 'string') return null;
    if (typeof value.authenticationIssuedAt !== 'number') return null;
    return value;
  } catch {
    return null;
  }
}

async function writeSession(session: StoredSession): Promise<void> {
  const payload = JSON.stringify(session);
  await getRedis()
    .multi()
    .set(userKey(session.uId), payload)
    .set(memberKey(session.mId), payload)
    .exec();
}

export function acceptsAuthentication(session: StoredSession, authenticationId: string): boolean {
  if (!authenticationId) return false;
  return authenticationId === session.currentAuthenticationId
    || authenticationId === session.previousAuthenticationId;
}

export async function getSession(id: string): Promise<StoredSession | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;
  const redis = getRedis();
  const raw = await redis.get(userKey(trimmed)) ?? await redis.get(memberKey(trimmed));
  if (!raw) return null;
  return parseSession(raw);
}

export function openSession(user: SessionUser): Promise<StoredSession> {
  return exclusive(async () => {
    const redis = getRedis();
    const raw = await redis.get(userKey(user.uId));
    const existing = raw ? parseSession(raw) : null;
    const session: StoredSession = {
      name: user.name,
      type: user.type,
      uId: user.uId,
      mId: user.mId,
      currentAuthenticationId: crypto.randomUUID(),
      previousAuthenticationId: existing?.currentAuthenticationId ?? null,
      authenticationIssuedAt: Date.now(),
    };
    const transaction = redis.multi();
    if (existing && existing.mId !== user.mId) transaction.del(memberKey(existing.mId));
    const payload = JSON.stringify(session);
    transaction.set(userKey(session.uId), payload).set(memberKey(session.mId), payload);
    await transaction.exec();
    return session;
  });
}

export function syncSessionUser(user: SessionUser): Promise<void> {
  return exclusive(async () => {
    const redis = getRedis();
    const raw = await redis.get(userKey(user.uId));
    if (!raw) return;
    const existing = parseSession(raw);
    if (!existing) return;
    if (existing.name === user.name && existing.type === user.type && existing.mId === user.mId) return;
    if (existing.mId !== user.mId) await redis.del(memberKey(existing.mId));
    await writeSession({
      ...existing,
      name: user.name,
      type: user.type,
      mId: user.mId,
    });
  });
}

export function closeSession(uId: string, mId: string): Promise<void> {
  return exclusive(async () => {
    const redis = getRedis();
    const raw = (uId && await redis.get(userKey(uId))) || (mId && await redis.get(memberKey(mId))) || null;
    const existing = raw ? parseSession(raw) : null;
    const keys = new Set<string>();
    if (uId) keys.add(userKey(uId));
    if (mId) keys.add(memberKey(mId));
    if (existing) {
      keys.add(userKey(existing.uId));
      keys.add(memberKey(existing.mId));
    }
    if (keys.size === 0) return;
    await redis.del([...keys]);
  });
}

async function rotateKey(key: string, now: number): Promise<void> {
  await exclusive(async () => {
    const raw = await getRedis().get(key);
    if (!raw) return;
    const session = parseSession(raw);
    if (!session) return;
    if (now - session.authenticationIssuedAt < AUTHENTICATION_ROTATE_MS) return;
    await writeSession({
      ...session,
      previousAuthenticationId: session.currentAuthenticationId,
      currentAuthenticationId: crypto.randomUUID(),
      authenticationIssuedAt: now,
    });
  });
}

export async function rotateDueSessions(now = Date.now()): Promise<void> {
  const keys: string[] = [];
  for await (const page of getRedis().scanIterator({ MATCH: `${USER_PREFIX}*`, COUNT: 100 })) {
    for (const key of page) keys.push(String(key));
  }
  for (const key of keys) await rotateKey(key, now);
}

export function startAuthenticationRotation(): void {
  if (rotationTimer) return;
  rotationTimer = setInterval(() => {
    void rotateDueSessions().catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
    });
  }, ROTATION_CHECK_MS);
  rotationTimer.unref();
}

export function stopAuthenticationRotation(): void {
  if (!rotationTimer) return;
  clearInterval(rotationTimer);
  rotationTimer = null;
}
