import { Schema, model } from 'mongoose';
import { RANKS, type Assignment as AssignmentData, type DayStatus, type EligibilitySnapshot, type Rank } from '../../shared/systemTypes.tsx';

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

export class Assignment {
  readonly id: string;
  readonly memberId: string;
  readonly jobId: string;
  readonly day: string;
  readonly slot: number;
  readonly eligibilitySnapshot: EligibilitySnapshot;
  readonly done: boolean;

  constructor(body: unknown) {
    if (!body || typeof body !== 'object') throw new TypeError('assignment is invalid');
    const data = body as {
      _id?: unknown
      memberId?: unknown
      jobId?: unknown
      day?: unknown
      slot?: unknown
      eligibilitySnapshot?: unknown
      done?: unknown
    };
    if (typeof data.memberId !== 'string' || data.memberId.trim() === '') throw new TypeError('assignment is invalid');
    if (typeof data.jobId !== 'string' || data.jobId.trim() === '') throw new TypeError('assignment is invalid');
    if (!this.isDate(data.day)) throw new TypeError('assignment is invalid');
    if (typeof data.slot !== 'number' || !Number.isInteger(data.slot) || data.slot < 0) throw new TypeError('assignment is invalid');
    if (!this.isSnapshot(data.eligibilitySnapshot)) throw new TypeError('assignment is invalid');
    if (typeof data.done !== 'boolean') throw new TypeError('assignment is invalid');
    this.id = data._id == null ? '' : String(data._id);
    this.memberId = data.memberId.trim();
    this.jobId = data.jobId.trim();
    this.day = data.day;
    this.slot = data.slot;
    this.eligibilitySnapshot = {
      rank: data.eligibilitySnapshot.rank,
      qualifications: [...new Set(data.eligibilitySnapshot.qualifications.map((item) => item.trim()).filter((item) => item !== ''))],
      dayStatus: data.eligibilitySnapshot.dayStatus,
      weight: data.eligibilitySnapshot.weight,
    };
    this.done = data.done;
  }

  toDocument(): AssignmentDocument {
    return {
      memberId: this.memberId,
      jobId: this.jobId,
      day: this.day,
      slot: this.slot,
      eligibilitySnapshot: this.eligibilitySnapshot,
      done: this.done,
    };
  }

  toJSON(id: unknown = this.id): AssignmentData & { id: string } {
    return {
      id: String(id),
      memberId: this.memberId,
      jobId: this.jobId,
      day: this.day,
      slot: this.slot,
      eligibilitySnapshot: this.eligibilitySnapshot,
      done: this.done,
    };
  }

  toString(): string {
    return `${this.day} ${this.memberId}`;
  }

  isDone(startHour: string, endHour: string, now = new Date()): boolean {
    return assignmentIsDone(this.memberId, this.day, startHour, endHour, now);
  }

  private isRank(value: unknown): value is Rank {
    return typeof value === 'string' && (RANKS as readonly string[]).includes(value);
  }

  private isDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  private isSnapshot(value: unknown): value is EligibilitySnapshot {
    if (!value || typeof value !== 'object') return false;
    const data = value as { rank?: unknown, qualifications?: unknown, dayStatus?: unknown, weight?: unknown };
    if (!this.isRank(data.rank)) return false;
    if (!Array.isArray(data.qualifications) || data.qualifications.some((item) => typeof item !== 'string')) return false;
    if (data.dayStatus !== 'home' && data.dayStatus !== 'miluim') return false;
    return typeof data.weight === 'number' && Number.isFinite(data.weight);
  }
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

export const AssignmentSchema = model<AssignmentDocument>('AssignmentSchema', assignments);
