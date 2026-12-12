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

  // Rank the given members for a job
  rank(
    members: readonly Member[], eligible: readonly Member[],
    jobId: string, range: TimeRange | null
  ): Member[] {
    if (eligible.length === 0) return [];

    // Calculate the mean of the members who are in miluim and can do this job
    const mean = this.mean(members, jobId);

    let ranked = [...eligible];
    ranked.sort((mem_l, mem_r) => {
      // Sort by gap from the mean
      const gap = (mem_l.countOf(jobId) - mean) - (mem_r.countOf(jobId) - mean);
      if (gap !== 0) return gap;

      // Sort by rest distance
      if (range) {
        const rest = mem_l.restDistance(range) - mem_r.restDistance(range);
        if (rest !== 0) return rest;
      }

      // Sort by weight
      if (mem_l.weight !== mem_r.weight) return mem_r.weight - mem_l.weight;

      // Sort by name
      return mem_l.name.localeCompare(mem_r.name, HEBREW_COLLATION);
    });

    return ranked;
  }

  // Choose a member to assign
  choose(cohort: readonly Member[], eligible: readonly Member[], jobId: string, range: TimeRange | null = null): Member | null {
    return this.rank(cohort, eligible, jobId, range)[0] ?? null;
  }
}
