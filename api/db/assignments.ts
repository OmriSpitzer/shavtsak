import { Schema, model } from 'mongoose';

export type AssignmentDocument = {
  memberId: string
  jobId: string
  done: boolean
  timestamp: Date
};

const assignments = new Schema<AssignmentDocument>({
  memberId: { type: String, required: true },
  jobId: { type: String, required: true },
  done: { type: Boolean, required: true, default: false },
  timestamp: { type: Date, required: true, default: Date.now },
}, { collection: 'assignments' });

assignments.index({ jobId: 1, memberId: 1 }, { unique: true });
assignments.index({ timestamp: 1 });

export const Assignments = model<AssignmentDocument>('Assignments', assignments);
