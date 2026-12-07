import { HEBREW_COLLATION } from './constants.tsx';
import type { Member } from './member.ts';

// Fairness class
export class Fairness {
  // Calculate mean of one job over the members who can do it
  private mean(members: readonly Member[], jobId: string): number {
    if (members.length === 0) return 0;
    const total = members.reduce((sum, member) => sum + member.countOf(jobId), 0);
    return total / members.length;
  }

  // Choose a member to assign
  choose(cohort: readonly Member[], eligible: readonly Member[], jobId: string): Member | null {
    if (eligible.length === 0) return null;

    // Calculate the mean of the members who are in miluim and can do this job
    const mean = this.mean(cohort, jobId);

    // Sort the eligible members by gap, weight, and name
    const ranked = [...eligible].sort((left, right) => {
      const gap = (left.countOf(jobId) - mean) - (right.countOf(jobId) - mean);
      if (gap !== 0) return gap;
      if (left.weight !== right.weight) return right.weight - left.weight;
      return left.name.localeCompare(right.name, HEBREW_COLLATION);
    });
    return ranked[0];
  }
}
