import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { config } from '../../config.js';
import {
  ActionLog,
  AssignmentSchema,
  JobSchema,
  MilitaryRank,
  Qualification,
  TransitionHours,
  User,
} from '../index.ts';

const models = {
  militaryRanks: MilitaryRank,
  qualifications: Qualification,
  users: User,
  jobs: JobSchema,
  transitionHours: TransitionHours,
  assignments: AssignmentSchema,
  actionLog: ActionLog,
};

const order = [
  'militaryRanks',
  'qualifications',
  'users',
  'jobs',
  'transitionHours',
  'assignments',
  'actionLog',
];

export async function insertSeeds() {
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
  if (!config.mongodbUri) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  try {
    await insertSeeds();
  } finally {
    await mongoose.disconnect();
  }
}
