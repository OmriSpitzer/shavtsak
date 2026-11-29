import { Schema, model } from 'mongoose';
import { RANKS, type DayStatus, type EligibilitySnapshot, type Rank } from '../../shared/systemTypes.tsx';

export type AssignmentDocument = {
  memberId: string
  jobId: string
  day: string
  slot: number
  eligibilitySnapshot: {
    rank: Rank
    qualifications: string[]
    dayStatus: DayStatus
    weight: number
  }
};

const eligibilitySnapshot = new Schema<EligibilitySnapshot>({
  rank: { type: String, required: true, enum: [...RANKS] },
  qualifications: { type: [String], default: [] },
  dayStatus: { type: String, required: true, enum: ['home', 'miluim'] },
  weight: { type: Number, required: true },
}, { _id: false });

const assignments = new Schema<AssignmentDocument>({
  memberId: { type: String, required: true },
  jobId: { type: String, required: true },
  day: { type: String, required: true },
  slot: { type: Number, required: true },
  eligibilitySnapshot: { type: eligibilitySnapshot, required: true },
}, { collection: 'assignments' });

assignments.index({ jobId: 1, day: 1, slot: 1 }, { unique: true });

export const Assignment = model<AssignmentDocument>('Assignment', assignments);
