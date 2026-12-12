import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db, Document } from 'mongodb';
import { isDirectRun, reportFailure, reviveSeed, withTestDb } from './testOnly.ts';

const seedDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../seed');

// Insert every JSON file in api/db/seed. The file name is the collection name.
export const runSeedTest = async (db: Db): Promise<void> => {
  const files = (await readdir(seedDir)).filter((file) => file.endsWith('.json')).sort();
  if (files.length === 0) throw new Error(`No seed files in ${seedDir}`);

  for (const file of files) {
    const raw = JSON.parse(await readFile(path.join(seedDir, file), 'utf8')) as unknown;
    if (!Array.isArray(raw)) throw new Error(`${file} must be a JSON array`);

    const docs = raw.map((row) => reviveSeed(row)) as Document[];
    const collection = path.basename(file, '.json');
    if (docs.length === 0) {
      console.log(`test: skipped empty seed ${collection}`);
      continue;
    }

    await db.collection(collection).insertMany(docs);
    console.log(`test: inserted ${docs.length} documents into ${collection}`);
  }
};

if (isDirectRun(import.meta.url)) {
  withTestDb(runSeedTest).then(() => process.exit(0)).catch(reportFailure);
}
