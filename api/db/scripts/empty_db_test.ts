import type { Db } from 'mongodb';
import { isDirectRun, reportFailure, withTestDb } from './testOnly.ts';

// Delete every document. Collections and indexes stay.
export const emptyDbTest = async (db: Db): Promise<void> => {
  const collections = await db.listCollections({}, { nameOnly: false }).toArray();
  let removed = 0;
  let touched = 0;

  for (const collection of collections) {
    if (collection.type && collection.type !== 'collection') continue;
    if (collection.name.startsWith('system.')) continue;
    const result = await db.collection(collection.name).deleteMany({});
    removed += result.deletedCount;
    touched += 1;
    console.log(`test: cleared ${result.deletedCount} documents from ${collection.name}`);
  }

  console.log(`test: removed ${removed} documents from ${touched} collections`);
};

if (isDirectRun(import.meta.url)) {
  withTestDb(emptyDbTest).then(() => process.exit(0)).catch(reportFailure);
}
