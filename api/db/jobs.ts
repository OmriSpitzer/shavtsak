import { Schema, model } from 'mongoose';

// Individual job counted on the fairness table.
export type JobDocument = {
  name: string
  weight: number
};

const jobs = new Schema<JobDocument>({
  name: { type: String, required: true, unique: true },
  weight: { type: Number, required: true, default: 1 },
}, { collection: 'jobs' });

export const Jobs = model<JobDocument>('Jobs', jobs);
