import type { DayStatus, Rank } from '../../shared/systemTypes.tsx';
import { DEFAULT_ASSIGNMENT_WEIGHT, HOURS_AFTER_ASSIGNMENT } from './constants.tsx';
import { clockInstant } from './opening.ts';
import type { PresenceStatus, TimeRange } from './types.ts';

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

function readTimestamp(value: Date | string | null): Date | null {
  if (value == null || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function shiftDay(day: string, amount: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return dayKey(new Date(year, month - 1, date + amount));
}

function laterStatus(value: string): PresenceStatus {
  if (value === 'miluim' || value === 'go' || value === 'return') return value;
  return 'home';
}

function presenceOn(day: string, status: PresenceStatus, hour: number): TimeRange | null {
  const start = clockInstant(day, '00:00');
  const end = clockInstant(shiftDay(day, 1), '00:00');
  if (start === null || end === null) return null;
  if (status === 'home') return null;
  if (status === 'miluim') return { start, end };
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  const cut = clockInstant(day, `${String(hour).padStart(2, '0')}:00`);
  if (cut === null) return null;
  if (status === 'go') return cut >= end ? null : { start: cut, end };
  if (status === 'return') return cut <= start ? null : { start, end: cut };
  return null;
}

// Member class
export class Member {
  // Time ranges
  private readonly spans: ShiftSpan[] = [];

  private readonly counts = new Map<string, number>();

  private readonly statusByDay = new Map<string, PresenceStatus>();

  // Member properties
  readonly name: string;
  readonly rank: Rank;
  readonly rankId: number;
  readonly qualifications: readonly string[];
  readonly horizon: readonly string[];
  readonly presence: readonly TimeRange[];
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
    this.horizon = Member.horizonOf(user.statusTimestamp);
    const today = laterStatus(user.status);
    const tomorrow = laterStatus(user.statusTomorrow);
    const dayAfter = laterStatus(user.statusDayAfterTomorrow);
    if (this.horizon.length === 3) {
      this.statusByDay.set(this.horizon[0], today);
      this.statusByDay.set(this.horizon[1], tomorrow);
      this.statusByDay.set(this.horizon[2], dayAfter);
    }
    this.presence = Member.presenceOf(
      this.horizon,
      today,
      user.statusHours,
      tomorrow,
      user.statusTomorrowHours,
      dayAfter,
      user.statusDayAfterTomorrowHours,
    );
  }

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
    for (const span of this.spans) {
      if (span.end <= range.start && (previous === null || span.end > previous.end)) {
        previous = { end: span.end, requireBreak: span.requireBreak };
      }
      if (span.start >= range.end && (nextStart === null || span.start < nextStart)) nextStart = span.start;
    }
    return { previous, nextStart };
  }

  inHorizon(day: string): boolean {
    return this.statusByDay.has(day);
  }

  statusOn(day: string): PresenceStatus | null {
    return this.statusByDay.get(day) ?? null;
  }

  // Status stored on the assignment. Go and return are miluim for the span that was filled.
  dutyStatus(day: string): DayStatus | null {
    const status = this.statusOn(day);
    if (status === 'home') return 'home';
    if (status === 'miluim' || status === 'go' || status === 'return') return 'miluim';
    return null;
  }

  covers(range: TimeRange): boolean {
    let cursor = range.start;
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
    const horizonEnd = clockInstant(shiftDay(this.horizon[2], 1), '00:00');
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

  private static horizonOf(timestamp: Date | string | null): string[] {
    const date = readTimestamp(timestamp);
    if (!date) return [];
    const first = dayKey(date);
    return [first, shiftDay(first, 1), shiftDay(first, 2)];
  }

  private static presenceOf(
    horizon: readonly string[],
    today: PresenceStatus,
    todayHour: number,
    tomorrow: PresenceStatus,
    tomorrowHour: number,
    dayAfter: PresenceStatus,
    dayAfterHour: number,
  ): TimeRange[] {
    if (horizon.length !== 3) return [];
    const intervals = [
      presenceOn(horizon[0], today, todayHour),
      presenceOn(horizon[1], tomorrow, tomorrowHour),
      presenceOn(horizon[2], dayAfter, dayAfterHour),
    ];
    return intervals.filter((interval): interval is TimeRange => interval !== null);
  }
}
