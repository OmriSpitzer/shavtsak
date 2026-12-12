import type { DayStatus, Rank } from '../../shared/systemTypes.tsx';
import { DEFAULT_ASSIGNMENT_WEIGHT, DEFAULT_HORIZON, HOURS_AFTER_ASSIGNMENT } from './constants.tsx';
import type { PresenceStatus, TimeRange } from './types.ts';
import { dateToDayKey, dayTimeToMiliseconds, shiftDay } from '../globals.ts';

// Shift span type
type DayAssignment = TimeRange & { requireBreak: boolean };

// Member status type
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
  // Schedule properties
  private readonly dayAssignments: DayAssignment[] = [];
  private readonly jobCounter = new Map<string, number>();
  private readonly statusByDay = new Map<string, PresenceStatus>();
  public horizon: string[] = []; // String dates of the member's presence horizon
  private presence: TimeRange[] = []; // Presence intervals of the member

  // Member properties
  readonly name: string;
  readonly rank: Rank;
  readonly rankId: number;
  readonly qualifications: readonly string[];
  readonly weight: number;

  constructor(user: MemberStatus, rankId: number, weight = DEFAULT_ASSIGNMENT_WEIGHT, horizon = DEFAULT_HORIZON) {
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
    else {
      const timestamp = user.statusTimestamp instanceof Date ? user.statusTimestamp : new Date(user.statusTimestamp);

      // Set the horizon for the member
      for (let i = 0; i < horizon; i++)
        this.horizon.push(shiftDay(dateToDayKey(timestamp), i));
    }

    // Set the status by day
    const dayStatuses = [user.status as PresenceStatus, user.statusTomorrow as PresenceStatus, user.statusDayAfterTomorrow as PresenceStatus];
    const userHours = [user.statusHours, user.statusTomorrowHours, user.statusDayAfterTomorrowHours];

    // Set the presence for the member in the created horizon
    for (let i = 0; i < this.horizon.length; i++) {
      // Map date key to status
      this.statusByDay.set(this.horizon[i], dayStatuses[i]);

      // Map date key to presence
      const interval = this.presenceOn(this.horizon[i], dayStatuses[i], userHours[i]);
      if (interval !== null) this.presence.push(interval);
    }
  }

  // Check if the member is present on a given day
  private presenceOn(day: string, status: PresenceStatus, hour: number): TimeRange | null {
    if (status === 'home'|| hour < 0 || hour > 23) return null;

    const start = dayTimeToMiliseconds(day, '00:00');
    const end = dayTimeToMiliseconds(shiftDay(day, 1), '00:00');

    if (status === 'miluim') return { start, end };

    // No cut was carried from the previous report, so the person is present the whole day.
    if ((status === 'go' || status === 'return') && hour === 0) return { start, end };

    // Calculate the the member's cutted time
    const cut = dayTimeToMiliseconds(day, `${String(hour).padStart(2, '0')}:00`);
    if (cut >= end || cut <= start) return null;

    return { 
      start: status === 'go' ? cut : start, 
      end: status === 'return' ? cut : end 
    };
  }

  // Check if in the horizon the member is in miluim
  get inMiluim(): boolean {
    return this.presence.length > 0;
  }

  // Check if the member occupies the given time range
  occupies(range: TimeRange): boolean {
    return this.dayAssignments.some((r) => r.start < range.end && range.start < r.end);
  }

  // Nearest stored shift before and after a time range
  nearestShift(range: TimeRange): {
    previous: { end: number, requireBreak: boolean } | null
    nextStart: number | null
  } {
    let previous: { end: number, requireBreak: boolean } | null = null;
    let nextStart: number | null = null;

    // Find the nearest shift before and after the given time range
    for (const span of this.dayAssignments) {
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

  // Get number of counted times the member has been assigned to a given job
  countOf(jobId: string): number {
    return this.jobCounter.get(jobId) ?? 0;
  }

  // Credit a finished assignment to the member
  credit(jobId: string, range: TimeRange | null, requireBreak = false): void {
    this.jobCounter.set(jobId, this.countOf(jobId) + 1);
    
    if (range) this.dayAssignments.push({ ...range, requireBreak });
  }

  // Check if the member covers the given time range
  covers(range: TimeRange): boolean {
    if (this.horizon.length === 0) return false;
    let cursor = range.start;

    // Check if the member covers the given time range
    for (const interval of this.presence) {
      if (interval.end <= cursor) continue;
      
      if (interval.start > cursor) return false;
      cursor = interval.end;
      if (cursor >= range.end) return true;
    }
    if (cursor >= range.end) return true;

    // Check if the member covers the given time range past the horizon
    const horizonEnd = dayTimeToMiliseconds(shiftDay(this.horizon[2], 1), '00:00');
    return horizonEnd !== null && cursor >= horizonEnd && range.end > cursor;
  }

  // Calculate the distance of both before and after shifts from the given time range
  restDistance(range: TimeRange): number {
    const { previous, nextStart } = this.nearestShift(range);
    
    // Calculations for before and after shifts
    const beforeRest = previous ? Math.abs((range.start - previous.end) - HOURS_AFTER_ASSIGNMENT) : 0;
    const afterRest = nextStart ? Math.abs((nextStart - range.end) - HOURS_AFTER_ASSIGNMENT) : 0;

    return beforeRest + afterRest;
  }

  // Release a finished assignment from the member
  release(jobId: string, range: TimeRange): void {
    // Decrement the job counter
    this.jobCounter.set(jobId, Math.max(0, this.countOf(jobId) - 1));

    // Remove the assignment from the day assignments
    const index = this.dayAssignments.findIndex((r) => r.start === range.start && r.end === range.end);
    if (index >= 0) this.dayAssignments.splice(index, 1);
  }
}
