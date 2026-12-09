import { Schema, model } from 'mongoose';
import { RANKS, WEEKDAYS, type MissionRecord, type Rank, type Weekday } from '../../shared/systemTypes.tsx';

// weekdays use the local calendar: 0 is Sunday and 6 is Saturday.
// An end hour at or before the start hour finishes the next day.
export type MissionDocument = {
  name: string
  jobId: string
  startDate: string
  endDate: string
  weekdays: Weekday[]
  requiredMembers: number
  startHour: string
  endHour: string
  minRank: Rank
  maxRank: Rank
  qualifications: string[]
  requireBreak: boolean
};

// Lean mission document as returned by Missions.find*.lean()
export type MissionLean = MissionDocument & {
  _id: unknown
};

// Mission class
export class Mission {
  readonly id: string;
  readonly name: string;
  readonly jobId: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly weekdays: Weekday[];
  readonly requiredMembers: number;
  readonly startHour: string;
  readonly endHour: string;
  readonly minRank: Rank;
  readonly maxRank: Rank;
  readonly qualifications: string[];
  readonly requireBreak: boolean;

  constructor(body: unknown) {
    if (!body || typeof body !== 'object') throw new TypeError('mission is invalid');
    const data = body as {
      _id?: unknown
      name?: unknown
      jobId?: unknown
      startDate?: unknown
      endDate?: unknown
      weekdays?: unknown
      requiredMembers?: unknown
      startHour?: unknown
      endHour?: unknown
      minRank?: unknown
      maxRank?: unknown
      qualifications?: unknown
      requireBreak?: unknown
    };
    if (typeof data.name !== 'string' || data.name.trim() === '') throw new TypeError('mission is invalid');
    if (typeof data.jobId !== 'string' || data.jobId.trim() === '') throw new TypeError('mission is invalid');
    if (!this.isDate(data.startDate) || !this.isDate(data.endDate) || data.endDate < data.startDate) throw new TypeError('mission is invalid');
    const days = data.weekdays;
    if (!Array.isArray(days) || days.length === 0 || days.some((day) => !this.isWeekday(day))) throw new TypeError('mission is invalid');
    const weekdays = WEEKDAYS.filter((day) => days.includes(day));
    if (weekdays.length !== new Set(days).size) throw new TypeError('mission is invalid');
    const requiredMembers = data.requiredMembers;
    if (typeof requiredMembers !== 'number' || !Number.isInteger(requiredMembers) || requiredMembers < 1) throw new TypeError('mission is invalid');
    if (!this.isClock(data.startHour) || !this.isClock(data.endHour)) throw new TypeError('mission is invalid');
    if (!this.isRank(data.minRank) || !this.isRank(data.maxRank)) throw new TypeError('mission is invalid');
    if (RANKS.indexOf(data.minRank) > RANKS.indexOf(data.maxRank)) throw new TypeError('mission is invalid');
    if (!Array.isArray(data.qualifications) || data.qualifications.some((item) => typeof item !== 'string')) throw new TypeError('mission is invalid');
    if (data.requireBreak !== undefined && typeof data.requireBreak !== 'boolean') throw new TypeError('mission is invalid');
    this.id = data._id == null ? '' : String(data._id);
    this.name = data.name.trim();
    this.jobId = data.jobId.trim();
    this.startDate = data.startDate;
    this.endDate = data.endDate;
    this.weekdays = weekdays;
    this.requiredMembers = requiredMembers;
    this.startHour = data.startHour;
    this.endHour = data.endHour;
    this.minRank = data.minRank;
    this.maxRank = data.maxRank;
    this.qualifications = [...new Set(data.qualifications.map((item) => item.trim()).filter((item) => item !== ''))];
    this.requireBreak = data.requireBreak ?? true;
  }

  toDocument(): MissionDocument {
    return {
      name: this.name,
      jobId: this.jobId,
      startDate: this.startDate,
      endDate: this.endDate,
      weekdays: this.weekdays,
      requiredMembers: this.requiredMembers,
      startHour: this.startHour,
      endHour: this.endHour,
      minRank: this.minRank,
      maxRank: this.maxRank,
      qualifications: this.qualifications,
      requireBreak: this.requireBreak,
    };
  }

  // Return JSON representation
  toJSON(id: unknown = this.id): MissionRecord {
    return {
      id: String(id),
      name: this.name,
      jobId: this.jobId,
      startDate: this.startDate,
      endDate: this.endDate,
      weekdays: this.weekdays,
      requiredMembers: this.requiredMembers,
      startHour: this.startHour,
      endHour: this.endHour,
      minRank: this.minRank,
      maxRank: this.maxRank,
      qualifications: this.qualifications,
      requireBreak: this.requireBreak,
    };
  }

  // Return string representation
  toString(): string {
    return this.name;
  }

  private static readonly quarterMinutes = new Set([0, 15, 30, 45]);

  private isRank(value: unknown): value is Rank {
    return typeof value === 'string' && (RANKS as readonly string[]).includes(value);
  }

  private isWeekday(value: unknown): value is Weekday {
    return typeof value === 'number' && (WEEKDAYS as readonly number[]).includes(value);
  }

  private isClock(value: unknown): value is string {
    if (typeof value !== 'string' || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(value)) return false;
    return Mission.quarterMinutes.has(Number(value.slice(3)));
  }

  private isDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }
}

const missions = new Schema<MissionDocument>({
  name: { type: String, required: true },
  jobId: { type: String, required: true },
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
  requireBreak: { type: Boolean, default: true },
}, { collection: 'missions' });

export const Missions = model<MissionDocument>('Missions', missions);
