import mongoose from 'mongoose';
import { ObjectId, type Db } from 'mongodb';
import { pathToFileURL } from 'node:url';
import CONFIG from '../../config.js';
import { openConnection } from '../connect.ts';

const TEST_DATABASE = 'test';

// Standalone test scripts only. Never import these from the server.
export const withTestDb = async (task: (db: Db) => Promise<void>): Promise<void> => {
  const uri = CONFIG.mongodbUri;
  if (!uri) throw new Error('MONGODB_URI is not set');
  assertTestTarget(uri);

  await openConnection(uri);
  try {
    const db = mongoose.connection.db;
    if (!db) throw new Error('Refusing to run: no database connection.');
    if (db.databaseName !== TEST_DATABASE) {
      throw new Error(`Refusing to run: connected to "${db.databaseName}", not "${TEST_DATABASE}".`);
    }
    await task(db);
  } finally {
    await mongoose.disconnect();
  }
};

// The database name has to be written in the URI. A missing name must not fall through to "test".
const assertTestTarget = (uri: string): void => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run: NODE_ENV is production. These scripts are for the test database only.');
  }

  const database = databaseName(uri);
  if (database !== TEST_DATABASE) {
    throw new Error(`Refusing to run: MONGODB_URI database is "${database ?? '(none)'}", not "${TEST_DATABASE}".`);
  }
};

const databaseName = (uri: string): string | null => {
  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error('Refusing to run: MONGODB_URI could not be parsed.');
  }
  const name = parsed.pathname.replace(/^\//, '').split('/')[0];
  return name ? decodeURIComponent(name) : null;
};

export const reviveSeed = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(reviveSeed);
  if (!value || typeof value !== 'object') return value;

  const record = value as Record<string, unknown>;
  if (typeof record.$oid === 'string' && Object.keys(record).length === 1) return new ObjectId(record.$oid);
  if (typeof record.$date === 'string' && Object.keys(record).length === 1) return new Date(record.$date);

  const revived: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(record)) {
    if (key === '_id' && typeof child === 'string' && /^[a-fA-F0-9]{24}$/.test(child)) {
      revived[key] = new ObjectId(child);
    } else if (typeof child === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(child)) {
      revived[key] = new Date(child);
    } else {
      revived[key] = reviveSeed(child);
    }
  }
  return revived;
};

export const isDirectRun = (scriptUrl: string): boolean => {
  const entry = process.argv[1];
  if (!entry) return false;
  if (pathToFileURL(entry).href === scriptUrl) return true;
  const entryName = entry.split(/[/\\]/).pop();
  const scriptName = decodeURIComponent(scriptUrl.split('/').pop() ?? '');
  return Boolean(entryName && scriptName && entryName === scriptName);
};

export const reportFailure = (error: unknown): void => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, 'mongodb://***'));
  process.exit(1);
};
