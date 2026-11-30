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
  done: boolean
};

function clockOnDay(day: string, hour: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(`${day}T${hour}`);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const hours = Number(match[4]);
  const minutes = Number(match[5]);
  if (month < 1 || month > 12 || date < 1 || date > 31 || hours > 23 || minutes > 59) return null;
  const value = new Date(year, month - 1, date, hours, minutes, 0, 0);
  if (value.getFullYear() !== year || value.getMonth() !== month - 1 || value.getDate() !== date) return null;
  return value;
}

// Done when a user has the assignment and the time is at or after its end.
export function assignmentIsDone(
  memberId: string,
  day: string,
  startHour: string,
  endHour: string,
  now = new Date(),
): boolean {
  if (!memberId.trim()) return false;
  const start = clockOnDay(day, startHour);
  const end = clockOnDay(day, endHour);
  if (!start || !end) return false;
  if (end.getTime() <= start.getTime()) end.setDate(end.getDate() + 1);
  return now.getTime() >= end.getTime();
}

const eligibilitySnapshot = new Schema<EligibilitySnapshot>({
  rank: { type: String, required: true, enum: [...RANKS] },
  qualifications: { type: [String], default: [] },
  dayStatus: { type: String, required: true, enum: ['home', 'miluim'] },
  weight: { type: Number, required: true, default: 1 },
}, { _id: false });

const assignments = new Schema<AssignmentDocument>({
  memberId: { type: String, required: true },
  jobId: { type: String, required: true },
  day: { type: String, required: true },
  slot: { type: Number, required: true },
  eligibilitySnapshot: { type: eligibilitySnapshot, required: true },
  done: { type: Boolean, required: true, default: false },
}, { collection: 'assignments' });

assignments.index({ jobId: 1, day: 1, slot: 1 }, { unique: true });

export const Assignment = model<AssignmentDocument>('Assignment', assignments);
