import type { DayStatus, Rank, UserRecord } from '../../shared/systemTypes.tsx';
import { DEFAULT_ASSIGNMENT_WEIGHT } from './constants.tsx';
import type { TimeRange } from './types.ts';

// Member class
export class Member {
  // Assignment counter
  count = 0;

  // Time ranges
  private readonly spans: TimeRange[] = [];
  
  // Member properties
  readonly uId: string;
  readonly name: string;
  readonly rank: Rank;
  readonly rankId: number;
  readonly qualifications: readonly string[];
  readonly days: Readonly<Record<string, DayStatus>>;
  readonly home: readonly { start: string; end: string }[];
  readonly weight: number;

  constructor(user: UserRecord, rankId: number, weight = DEFAULT_ASSIGNMENT_WEIGHT) {
    // Check if the member rank is missing
    if (!user.rank) throw new TypeError('member rank is missing');

    // Set the member properties
    this.uId = user.uId;
    this.name = user.name;
    this.rank = user.rank;
    this.rankId = rankId;
    this.qualifications = user.qualifications;
    this.days = user.days;
    this.home = user.home;
    this.weight = weight;
  }

  // Check if the member occupies the given time range
  occupies(range: TimeRange): boolean {
    return this.spans.some((span) => span.start < range.end && range.start < span.end);
  }

  // Credit a finished assignment
  credit(range: TimeRange | null): void {
    this.count += 1;
    if (range) this.spans.push(range);
  }

  // Take a time range
  take(range: TimeRange): void {
    this.credit(range);
  }
}
