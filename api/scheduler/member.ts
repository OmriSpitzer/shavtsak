import type { DayStatus, Rank } from '../../shared/systemTypes.tsx';
import { DEFAULT_ASSIGNMENT_WEIGHT } from './constants.tsx';

export type TimeRange = {
  start: number
  end: number
};

export class Member {
  count = 0;
  private readonly spans: TimeRange[] = [];

  constructor(
    readonly uId: string,
    readonly name: string,
    readonly rank: Rank,
    readonly rankId: number,
    readonly qualifications: readonly string[],
    readonly days: Readonly<Record<string, DayStatus>>,
    readonly home: readonly { start: string; end: string }[],
    readonly weight = DEFAULT_ASSIGNMENT_WEIGHT,
  ) {}

  occupies(range: TimeRange): boolean {
    return this.spans.some((span) => span.start < range.end && range.start < span.end);
  }

  // A finished assignment counts even when its hours cannot be placed on a clock.
  credit(range: TimeRange | null): void {
    this.count += 1;
    if (range) this.spans.push(range);
  }

  take(range: TimeRange): void {
    this.credit(range);
  }
}
