import { HEBREW_COLLATION } from './constants.tsx';
import type { Member } from './member.ts';
import type { TimeRange } from './types.ts';

// Fairness class
export class Fairness {
  // Calculate mean of one job over the members who can do it
  private mean(members: readonly Member[], jobId: string): number {
    if (members.length === 0) return 0;
    const total = members.reduce((sum, member) => sum + member.countOf(jobId), 0);
    return total / members.length;
  }

  rank(cohort: readonly Member[], eligible: readonly Member[], jobId: string, range: TimeRange | null): Member[] {
    if (eligible.length === 0) return [];

    // Calculate the mean of the members who are in miluim and can do this job
    const mean = this.mean(cohort, jobId);

    // Furthest below the mean first, then rest closest to HOURS_AFTER_ASSIGNMENT, then weight and name
    return [...eligible].sort((left, right) => {
      const gap = (left.countOf(jobId) - mean) - (right.countOf(jobId) - mean);
      if (gap !== 0) return gap;
      if (range) {
        const rest = left.restDistance(range) - right.restDistance(range);
        if (rest !== 0) return rest;
      }
      if (left.weight !== right.weight) return right.weight - left.weight;
      return left.name.localeCompare(right.name, HEBREW_COLLATION);
    });
  }

  // Choose a member to assign
  choose(cohort: readonly Member[], eligible: readonly Member[], jobId: string, range: TimeRange | null = null): Member | null {
    return this.rank(cohort, eligible, jobId, range)[0] ?? null;
  }
}
