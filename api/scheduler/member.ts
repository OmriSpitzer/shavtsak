import type { DayStatus, Rank } from '../../shared/systemTypes.tsx';
import { DEFAULT_ASSIGNMENT_WEIGHT, HOURS_AFTER_ASSIGNMENT } from './constants.tsx';
import type { PresenceStatus, TimeRange } from './types.ts';
import { dayKeyToDate, dateToDayKey, dayTimeToMiliseconds } from '../globals.ts';

// Shift a day by a given amount
const shiftDay = (day: string, amount: number): string => {
  const [year, month, date] = day.split('-').map(Number);
  return dateToDayKey(new Date(year, month - 1, date + amount));
}

type ShiftSpan = TimeRange & { requireBreak: boolean };

export type MemberStatus = {
  name: string
  rank: Rank
  qualifications: readonly string[]
  statusTimestamp: Date | string | null
  status: string
  statusHours: number
  statusTomorrow: string
  statusTomorrowHours: number
  statusDayAfterTomorrow: string
  statusDayAfterTomorrowHours: number
};

// Member class
export class Member {

  private readonly spans: ShiftSpan[] = [];
  private readonly counts = new Map<string, number>();
  private readonly statusByDay = new Map<string, PresenceStatus>();

  // Member properties
  readonly name: string;
  readonly rank: Rank;
  readonly rankId: number;
  readonly qualifications: readonly string[];
  readonly horizon: readonly string[];
  readonly presence: readonly TimeRange[] = [];
  readonly weight: number;

  constructor(user: MemberStatus, rankId: number, weight = DEFAULT_ASSIGNMENT_WEIGHT) {
    // Check if the member rank is missing
    if (!user.rank) throw new TypeError('member rank is missing');

    // Set the member properties
    this.name = user.name;
    this.rank = user.rank;
    this.rankId = rankId;
    this.qualifications = user.qualifications;
    this.weight = weight;

    // Set the horizon for the member
    if (!user.statusTimestamp) this.horizon = [];
    else{
      const timestamp = user.statusTimestamp instanceof Date ? user.statusTimestamp : new Date(user.statusTimestamp);
      const first = dateToDayKey(timestamp);
      this.horizon = [first, shiftDay(first, 1), shiftDay(first, 2)];
    }

    // Set the status by day
    const dayStatuses = [
      user.status as PresenceStatus, 
      user.statusTomorrow as PresenceStatus, 
      user.statusDayAfterTomorrow as PresenceStatus
    ];
    const userHours = [
      user.statusHours, 
      user.statusTomorrowHours, 
      user.statusDayAfterTomorrowHours
    ];
    const presence: TimeRange[] = [];
    for (let i = 0; i < this.horizon.length; i++){
      this.statusByDay.set(this.horizon[i], dayStatuses[i]);
      const interval = this.presenceOn(this.horizon[i], dayStatuses[i], userHours[i]);
      if (interval !== null) presence.push(interval);
    }
    this.presence = presence;
  }

  // Check if the member is present on a given day
  private presenceOn(day: string, status: PresenceStatus, hour: number): TimeRange | null {
    const start = dayTimeToMiliseconds(day, '00:00');
    const end = dayTimeToMiliseconds(shiftDay(day, 1), '00:00');

    if (start === null || end === null) return null;
    if (status === 'home') return null;
    if (status === 'miluim') return { start, end };
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
    const cut = dayTimeToMiliseconds(day, `${String(hour).padStart(2, '0')}:00`);
    if (cut === null) return null;
    if (status === 'go') return cut >= end ? null : { start: cut, end };
    if (status === 'return') return cut <= start ? null : { start, end: cut };
    return null;
  }

  // Check if the member is in miluim
  get inMiluim(): boolean {
    return this.presence.length > 0;
  }

  // Check if the member occupies the given time range
  occupies(range: TimeRange): boolean {
    return this.spans.some((span) => span.start < range.end && range.start < span.end);
  }

  // Nearest stored shift before and after a time range
  nearestShift(range: TimeRange): {
    previous: { end: number, requireBreak: boolean } | null
    nextStart: number | null
  } {
    let previous: { end: number, requireBreak: boolean } | null = null;
    let nextStart: number | null = null;

    // Find the nearest shift before and after the given time range
    for (const span of this.spans) {
      if (span.end <= range.start && (previous === null || span.end > previous.end)) {
        previous = { end: span.end, requireBreak: span.requireBreak };
      }
      if (span.start >= range.end && (nextStart === null || span.start < nextStart)) nextStart = span.start;
    }

    return { previous, nextStart };
  }

  // Check if the member is in the horizon
  inHorizon(day: string): boolean {
    return this.statusByDay.has(day);
  }

  // Get the status of the member on a given day
  statusOn(day: string): PresenceStatus | null {
    return this.statusByDay.get(day) ?? null;
  }

  // Get the duty status of the member on a given day
  dutyStatus(day: string): DayStatus | null {
    const status = this.statusOn(day);
    if (status === 'miluim' || status === 'go' || status === 'return') return 'miluim';

    return status;
  }

  // Check if the member covers the given time range
  covers(range: TimeRange): boolean {
    let cursor = range.start;

    // Check if the member covers the given time range
    const intervals = [...this.presence].sort((left, right) => left.start - right.start);
    for (const interval of intervals) {
      if (interval.end <= cursor) continue;
      if (interval.start > cursor) return false;
      cursor = interval.end;
      if (cursor >= range.end) return true;
    }
    if (cursor >= range.end) return true;
    return this.continuesPastHorizon(range, cursor);
  }

  // A shift that starts inside the known days may finish after the last midnight.
  private continuesPastHorizon(range: TimeRange, cursor: number): boolean {
    if (this.horizon.length !== 3 || range.start >= cursor) return false;
    const horizonEnd = dayTimeToMiliseconds(shiftDay(this.horizon[2], 1), '00:00');
    return horizonEnd !== null && cursor >= horizonEnd && range.end > cursor;
  }

  restDistance(range: TimeRange): number {
    const rest = HOURS_AFTER_ASSIGNMENT;
    const { previous, nextStart } = this.nearestShift(range);
    let distance = 0;
    if (previous) distance += Math.abs((range.start - previous.end) - rest);
    if (nextStart !== null) distance += Math.abs((nextStart - range.end) - rest);
    return distance;
  }

  countOf(jobId: string): number {
    return this.counts.get(jobId) ?? 0;
  }

  // Credit a finished assignment
  credit(jobId: string, range: TimeRange | null, requireBreak = false): void {
    this.counts.set(jobId, this.countOf(jobId) + 1);
    if (range) this.spans.push({ ...range, requireBreak });
  }

  // Take a time range
  take(jobId: string, range: TimeRange, requireBreak = false): void {
    this.credit(jobId, range, requireBreak);
  }

  release(jobId: string, range: TimeRange): void {
    this.counts.set(jobId, Math.max(0, this.countOf(jobId) - 1));
    const index = this.spans.findIndex((span) => span.start === range.start && span.end === range.end);
    if (index >= 0) this.spans.splice(index, 1);
  }
}
