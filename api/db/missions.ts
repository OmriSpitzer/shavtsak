import { Schema, model } from 'mongoose';
import { WEEKDAYS, type MissionRecord, type Weekday } from '../../shared/systemTypes.tsx';

// weekdays use the local calendar: 0 is Sunday and 6 is Saturday.
// An end hour at or before the start hour finishes the next day.
export type MissionDocument = {
  name: string
  jobId: string
  startDate: string
  endDate: string
  weekdays: Weekday[]
  requiredMembers: number
  minMembers: number
  maxMembers: number
  startHour: string
  endHour: string
  minRank: string
  maxRank: string
  qualifications: string[]
  requireBreak: boolean
  preferLastPatrol: boolean
};

// Lean mission document as returned by Missions.find*.lean()
export type MissionLean = MissionDocument & {
  _id: unknown
};

// Minimum the scheduler fills, and maximum a hand add may reach.
// A stored mission that has only requiredMembers uses that count for both.
export function memberCounts(source: { minMembers?: unknown, maxMembers?: unknown, requiredMembers?: unknown }): { minMembers: number, maxMembers: number } | null {
  const count = (value: unknown): number | null => (
    typeof value === 'number' && Number.isInteger(value) && value >= 1 ? value : null
  );
  const minMembers = count(source.minMembers) ?? count(source.requiredMembers);
  if (minMembers === null) return null;
  const statedMax = count(source.maxMembers);
  if (statedMax !== null && statedMax < minMembers) return null;
  return { minMembers, maxMembers: statedMax ?? minMembers };
}

// Mission class
export class Mission {
  readonly id: string;
  readonly name: string;
  readonly jobId: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly weekdays: Weekday[];
  readonly minMembers: number;
  readonly maxMembers: number;
  readonly startHour: string;
  readonly endHour: string;
  readonly minRank: string;
  readonly maxRank: string;
  readonly qualifications: string[];
  readonly requireBreak: boolean;
  readonly preferLastPatrol: boolean;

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
      minMembers?: unknown
      maxMembers?: unknown
      startHour?: unknown
      endHour?: unknown
      minRank?: unknown
      maxRank?: unknown
      qualifications?: unknown
      requireBreak?: unknown
      preferLastPatrol?: unknown
    };
    if (typeof data.name !== 'string' || data.name.trim() === '') throw new TypeError('mission is invalid');
    if (typeof data.jobId !== 'string' || data.jobId.trim() === '') throw new TypeError('mission is invalid');
    if (!this.isDate(data.startDate) || !this.isDate(data.endDate) || data.endDate < data.startDate) throw new TypeError('mission is invalid');
    const days = data.weekdays;
    if (!Array.isArray(days) || days.length === 0 || days.some((day) => !this.isWeekday(day))) throw new TypeError('mission is invalid');
    const weekdays = WEEKDAYS.filter((day) => days.includes(day));
    if (weekdays.length !== new Set(days).size) throw new TypeError('mission is invalid');
    const counts = memberCounts(data);
    if (!counts) throw new TypeError('mission is invalid');
    if (!this.isClock(data.startHour) || !this.isClock(data.endHour)) throw new TypeError('mission is invalid');
    if (!this.isRank(data.minRank) || !this.isRank(data.maxRank)) throw new TypeError('mission is invalid');
    if (!Array.isArray(data.qualifications) || data.qualifications.some((item) => typeof item !== 'string')) throw new TypeError('mission is invalid');
    if (data.requireBreak !== undefined && typeof data.requireBreak !== 'boolean') throw new TypeError('mission is invalid');
    if (data.preferLastPatrol !== undefined && typeof data.preferLastPatrol !== 'boolean') throw new TypeError('mission is invalid');
    this.id = data._id == null ? '' : String(data._id);
    this.name = data.name.trim();
    this.jobId = data.jobId.trim();
    this.startDate = data.startDate;
    this.endDate = data.endDate;
    this.weekdays = weekdays;
    this.minMembers = counts.minMembers;
    this.maxMembers = counts.maxMembers;
    this.startHour = data.startHour;
    this.endHour = data.endHour;
    this.minRank = data.minRank.trim();
    this.maxRank = data.maxRank.trim();
    this.qualifications = [...new Set(data.qualifications.map((item) => item.trim()).filter((item) => item !== ''))];
    this.requireBreak = data.requireBreak ?? true;
    this.preferLastPatrol = data.preferLastPatrol === true;
  }

  toDocument(): MissionDocument {
    return {
      name: this.name,
      jobId: this.jobId,
      startDate: this.startDate,
      endDate: this.endDate,
      weekdays: this.weekdays,
      requiredMembers: this.minMembers,
      minMembers: this.minMembers,
      maxMembers: this.maxMembers,
      startHour: this.startHour,
      endHour: this.endHour,
      minRank: this.minRank,
      maxRank: this.maxRank,
      qualifications: this.qualifications,
      requireBreak: this.requireBreak,
      preferLastPatrol: this.preferLastPatrol,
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
      minMembers: this.minMembers,
      maxMembers: this.maxMembers,
      startHour: this.startHour,
      endHour: this.endHour,
      minRank: this.minRank,
      maxRank: this.maxRank,
      qualifications: this.qualifications,
      requireBreak: this.requireBreak,
      preferLastPatrol: this.preferLastPatrol,
    };
  }

  // Return string representation
  toString(): string {
    return this.name;
  }

  private static readonly quarterMinutes = new Set([0, 15, 30, 45]);

  private isRank(value: unknown): value is string {
    return typeof value === 'string' && value.trim() !== '';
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
  minMembers: { type: Number },
  maxMembers: { type: Number },
  startHour: { type: String, required: true },
  endHour: { type: String, required: true },
  minRank: { type: String, required: true },
  maxRank: { type: String, required: true },
  qualifications: { type: [String], default: [] },
  requireBreak: { type: Boolean, default: true },
  preferLastPatrol: { type: Boolean, default: false },
}, { collection: 'missions' });

export const Missions = model<MissionDocument>('Missions', missions);
