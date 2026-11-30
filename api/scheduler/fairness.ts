import { HEBREW_COLLATION } from './constants.tsx';
import type { Member } from './member.ts';

// Picks the member furthest below the mean. Weight, then Hebrew name, breaks a tie.
export class Fairness {
  mean(members: readonly Member[]): number {
    if (members.length === 0) return 0;
    const total = members.reduce((sum, member) => sum + member.count, 0);
    return total / members.length;
  }

  choose(members: readonly Member[], eligible: readonly Member[]): Member | null {
    if (eligible.length === 0) return null;
    const mean = this.mean(members);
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
