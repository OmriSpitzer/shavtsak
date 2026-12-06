import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import CONFIG from '../../config.js';
import {
  Assignments,
  Jobs,
  MilitaryRanks,
  Missions,
  Qualifications,
  Globals,
  Users,
} from '../index.ts';

const models = {
  militaryRanks: MilitaryRanks,
  qualifications: Qualifications,
  users: Users,
  jobs: Jobs,
  missions: Missions,
  globals: Globals,
  assignments: Assignments,
};

const order = [
  'militaryRanks',
  'qualifications',
  'users',
  'jobs',
  'missions',
  'globals',
  'assignments',
];

// Drop indexes that are not on the current schema, then create the ones that are.
export async function alignSchemaIndexes() {
  const database = mongoose.connection.db;
  if (!database) throw new Error('MongoDB is not connected');
  const present = new Set((await database.listCollections({}, { nameOnly: true }).toArray()).map((item) => item.name));
  for (const model of Object.values(models)) {
    const name = model.collection.collectionName;
    if (present.has(name)) await model.syncIndexes();
    else await model.createIndexes();
  }
}

export async function insertSeeds() {
  await alignSchemaIndexes();
  const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../seed');
  const names = (await readdir(directory))
    .filter((name) => name.endsWith('.json'))
    .map((name) => path.basename(name, '.json'))
    .sort((left, right) => {
      const leftIndex = order.indexOf(left);
      const rightIndex = order.indexOf(right);
      const leftRank = leftIndex === -1 ? order.length : leftIndex;
      const rightRank = rightIndex === -1 ? order.length : rightIndex;
      return leftRank - rightRank || left.localeCompare(right);
    });

  for (const name of names) {
    const model = models[name];
    if (!model) throw new Error(`No collection for seed ${name}.json`);
    const rows = JSON.parse(await readFile(path.join(directory, `${name}.json`), 'utf8'));
    if (!Array.isArray(rows)) throw new Error(`Seed ${name}.json must be an array`);
    if (rows.length > 0) await model.insertMany(rows);
    console.log(`${name}: ${rows.length}`);
  }
}

function isDirectRun() {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(path.resolve(entry)).href;
}

if (isDirectRun()) {
  if (!CONFIG.mongodbUri) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(CONFIG.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  try {
    await insertSeeds();
  } finally {
    await mongoose.disconnect();
  }
}
