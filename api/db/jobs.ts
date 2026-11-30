import { Schema, model } from 'mongoose';
import { RANKS, type Rank, type Weekday } from '../../shared/systemTypes.tsx';

// weekdays use the local calendar: 0 is Sunday and 6 is Saturday.
// An end hour at or before the start hour finishes the next day.
export type JobDocument = {
  name: string
  startDate: string
  endDate: string
  weekdays: Weekday[]
  requiredMembers: number
  startHour: string
  endHour: string
  minRank: Rank
  maxRank: Rank
  qualifications: string[]
};

const jobs = new Schema<JobDocument>({
  name: { type: String, required: true },
  startDate: { type: String, required: true },
  endDate: { type: String, required: true },
  weekdays: {
    type: [Number],
    required: true,
    validate: {
      validator: (value: number[]) => value.length > 0 && value.every((day) => Number.isInteger(day) && day >= 0 && day <= 6),
      message: 'weekdays must be integers from 0 to 6',
    },
  },
  requiredMembers: { type: Number, required: true },
  startHour: { type: String, required: true },
  endHour: { type: String, required: true },
  minRank: { type: String, required: true, enum: [...RANKS] },
  maxRank: { type: String, required: true, enum: [...RANKS] },
  qualifications: { type: [String], default: [] },
}, { collection: 'jobs' });

export const Job = model<JobDocument>('Job', jobs);
