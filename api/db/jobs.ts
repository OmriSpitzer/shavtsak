import { Schema, model } from 'mongoose';
import { RANKS, type Rank } from '../../shared/systemTypes.tsx';

export type JobDocument = {
  name: string
  period: string
  days: string[]
  requiredMembers: number
  startHour: string
  endHour: string
  minRank: Rank
  maxRank: Rank
  qualifications: string[]
};

const jobs = new Schema<JobDocument>({
  name: { type: String, required: true },
  period: { type: String, required: true },
  days: { type: [String], required: true },
  requiredMembers: { type: Number, required: true },
  startHour: { type: String, required: true },
  endHour: { type: String, required: true },
  minRank: { type: String, required: true, enum: [...RANKS] },
  maxRank: { type: String, required: true, enum: [...RANKS] },
  qualifications: { type: [String], default: [] },
}, { collection: 'jobs' });

export const Job = model<JobDocument>('Job', jobs);
