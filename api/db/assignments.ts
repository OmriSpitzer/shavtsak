import { Schema, model, type Model } from 'mongoose';

// Assignment doc type
export type AssignmentDocument = {
  memberId: string
  jobId: string
  day?: string
  startHour?: string
  endHour?: string
  done: boolean
  timestamp: Date
};

export type FairnessCount = {
  memberId: string
  jobId: string
  count: number
};

type AssignmentModel = Model<AssignmentDocument> & {
  fairnessCounts(): Promise<FairnessCount[]>
};

const assignments = new Schema<AssignmentDocument, AssignmentModel>({
  memberId: { type: String, required: true },
  jobId: { type: String, required: true },
  day: { type: String },
  startHour: { type: String },
  endHour: { type: String },
  done: { type: Boolean, required: true, default: false },
  timestamp: { type: Date, required: true, default: Date.now },
}, { collection: 'assignments' });

// Indexes
assignments.index({ jobId: 1, day: 1, memberId: 1 }, { unique: true });
assignments.index({ day: 1 });
assignments.index({ timestamp: 1 });

// Sparse assignment counts per member and job (via mission.jobId).
assignments.statics.fairnessCounts = function fairnessCounts(): Promise<FairnessCount[]> {
  return this.aggregate<FairnessCount>([
    {
      $lookup: {
        from: 'missions',
        let: { missionId: '$jobId' },
        pipeline: [
          { $match: { $expr: { $eq: [{ $toString: '$_id' }, '$$missionId'] } } },
          { $project: { jobId: 1 } },
        ],
        as: 'mission',
      },
    },
    { $unwind: '$mission' },
    {
      $group: {
        _id: { memberId: '$memberId', jobId: '$mission.jobId' },
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        memberId: '$_id.memberId',
        jobId: { $toString: '$_id.jobId' },
        count: 1,
      },
    },
  ]);
};

export const Assignments = model<AssignmentDocument, AssignmentModel>('Assignments', assignments);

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
