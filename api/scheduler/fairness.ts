import { HEBREW_COLLATION } from './constants.tsx';
import type { Member } from './member.ts';

// Fairness class
export class Fairness {
  // Calculate mean of the members counted assignments
  private mean(members: readonly Member[]): number {
    if (members.length === 0) return 0;
    const total = members.reduce((sum, member) => sum + member.count, 0);
    return total / members.length;
  }

  // -----------------------------------------------------------------------------------------------
  // -----------------------------------------------------------------------------------------------
  // TODO: Go over choose method
  // -----------------------------------------------------------------------------------------------
  // -----------------------------------------------------------------------------------------------
  // Choose a member to assign
  choose(members: readonly Member[], eligible: readonly Member[]): Member | null {
    if (eligible.length === 0) return null;

    // Calculate the mean of the members
    const mean = this.mean(members);

    // Sort the eligible members by gap, weight, name, and uId
    const ranked = [...eligible].sort((left, right) => {
      const gap = (left.count - mean) - (right.count - mean);
      if (gap !== 0) return gap;
      if (left.weight !== right.weight) return right.weight - left.weight;
      const name = left.name.localeCompare(right.name, HEBREW_COLLATION);
      if (name !== 0) return name;
      return left.uId.localeCompare(right.uId);
    });
    return ranked[0];
  }
}
