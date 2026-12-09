import { Schema, model } from 'mongoose';

// Assignment doc type
export type AssignmentDocument = {
  memberId: string
  jobId: string
  day?: string
  done: boolean
  timestamp: Date
};

// Assignment schema
const assignments = new Schema<AssignmentDocument>({
  memberId: { type: String, required: true },
  jobId: { type: String, required: true },
  day: { type: String },
  done: { type: Boolean, required: true, default: false },
  timestamp: { type: Date, required: true, default: Date.now },
}, { collection: 'assignments' });

// Indexes
assignments.index({ jobId: 1, day: 1, memberId: 1 }, { unique: true });
assignments.index({ day: 1 });
assignments.index({ timestamp: 1 });

// Assignment model
export const Assignments = model<AssignmentDocument>('Assignments', assignments);