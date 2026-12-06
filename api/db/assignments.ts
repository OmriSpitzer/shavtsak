import { Schema, model } from 'mongoose';

export type AssignmentDocument = {
  memberId: string
  jobId: string
  day?: string
  done: boolean
  timestamp: Date
};

const assignments = new Schema<AssignmentDocument>({
  memberId: { type: String, required: true },
  jobId: { type: String, required: true },
  day: { type: String },
  done: { type: Boolean, required: true, default: false },
  timestamp: { type: Date, required: true, default: Date.now },
}, { collection: 'assignments' });

assignments.index({ jobId: 1, day: 1, memberId: 1 }, { unique: true });
assignments.index({ day: 1 });
assignments.index({ timestamp: 1 });

export const Assignments = model<AssignmentDocument>('Assignments', assignments);

// Drop the old job+person unique index so the same person can keep a mission on later days.
export async function ensureAssignmentIndexes(): Promise<void> {
  try {
    const indexes = await Assignments.collection.indexes();
    for (const index of indexes) {
      const key = index.key ?? {};
      const fields = Object.keys(key);
      const legacy = index.unique && fields.length === 2 && key.jobId === 1 && key.memberId === 1;
      if (legacy && index.name) await Assignments.collection.dropIndex(index.name);
    }
  } catch {
    // The collection is created when the indexes below are synced.
  }
  await Assignments.syncIndexes();
}
