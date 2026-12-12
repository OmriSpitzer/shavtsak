import { RANKS } from '../../shared/systemTypes.tsx';
import { rankLevels } from '../globals.ts';
import { Eligibility } from './eligibility.ts';
import { Fairness } from './fairness.ts';
import { Member } from './member.ts';
import { Opening } from './opening.ts';
import type {
  ScheduledAssignment, SchedulerAssignment, SchedulerInput, SchedulerJob,
} from './types.ts';

type Placement = {
  member: Member,
  opening: Opening,
  range: NonNullable<ReturnType<Opening['range']>>,
  assignment: ScheduledAssignment
};

type EmptyOpening = {
  opening: Opening,
  range: NonNullable<ReturnType<Opening['range']>>
};

type PatrolSeat = {
  member: Member
  end: number
  block: string
  slot: number
};

// Scheduler class
export class Scheduler {
  // Create a new schedule
  static create(input: SchedulerInput): ScheduledAssignment[] {
    const fairness = new Fairness();  // Fairness object
    const rankIds = rankLevels(input.ranks);  // Map of rank names to their levels
    const members = Scheduler.members(input.users, rankIds);  // Array of members objects

    const eligibility = new Eligibility(rankIds);  // Eligibility object
    const horizon = Scheduler.horizonOf(members);  // Set of days
    const openings = Scheduler.openSlots(input.jobs, horizon, input.doneAssignments);  // Array of openings

    // Generate a map for all members that can perform the missions
    const availabilityMap = Scheduler.availableMembersForJobMap(members, input.jobs, eligibility);

    // Credit the done assignments
    Scheduler.creditDone(members, input.jobs, input.doneAssignments);
    const scarcity = Scheduler.slotScarcity(members, openings, eligibility);
    Scheduler.sortOpenings(openings, scarcity);

    // Create the schedule
    return Scheduler.fill(openings, availabilityMap, eligibility, fairness, input.jobs, input.doneAssignments, members);
  }

  // Return the eligible members for an opening
  private static eligibleFor(opening: Opening, availabilityMap: ReadonlyMap<string, Member[]>, eligibility: Eligibility, isBias = false): Member[] {
    const mappedMembers = availabilityMap.get(opening.fairnessJobId) ?? [];
    return mappedMembers.filter((m) => eligibility.isAllowed(m, opening, isBias) && m.dutyStatus(opening.day) === 'miluim');
  }

  // Create an assignment for a member
  private static assignmentOf(member: Member, opening: Opening): ScheduledAssignment {
    return {
      memberId: member.name,
      jobId: opening.jobId,
      day: opening.day,
      slot: opening.slot,
      done: false,
      eligibilitySnapshot: {
        rank: member.rank,
        qualifications: [...member.qualifications],
        dayStatus: member.dutyStatus(opening.day) ?? 'miluim',
        weight: member.weight,
      },
    };
  }

  // Fill the openings
  private static fill(
    openings: readonly Opening[], availabiltyMap: ReadonlyMap<string, Member[]>,
    eligibility: Eligibility, fairness: Fairness,
    jobs: readonly SchedulerJob[], doneAssignments: readonly SchedulerAssignment[],
    members: readonly Member[],
  ): ScheduledAssignment[] {
    // Array of placed members
    const placed: Placement[] = [];

    // Set of filled slots
    const filled = new Set<string>();

    // People already on a סיור block, finished rows first and new placements as they happen
    const patrolIds = new Set(jobs.filter((job) => job.name.startsWith('סיור -')).map((job) => job.id));
    const patrolSeats: PatrolSeat[] = [];
    const memberByName = new Map(members.map((member) => [member.name, member]));
    for (const assignment of doneAssignments) {
      if (!patrolIds.has(assignment.jobId)) continue;
      const member = memberByName.get(assignment.memberId);
      const job = jobs.find((item) => item.id === assignment.jobId);
      if (!member || !job) continue;
      const range = new Opening(
        job.id, job.name, assignment.day, assignment.slot,
        assignment.startHour || job.startHour,
        assignment.endHour || job.endHour,
        job.minRank, job.maxRank, job.qualifications, job.requireBreak,
        job.fairnessJobId, job.preferLastPatrol,
      ).range();
      if (!range) continue;
      patrolSeats.push({ member, end: range.end, block: `${job.id}|${assignment.day}`, slot: assignment.slot });
    }

    const rememberPatrol = (member: Member, opening: Opening, end: number) => {
      if (!patrolIds.has(opening.jobId)) return;
      patrolSeats.push({ member, end, block: `${opening.jobId}|${opening.day}`, slot: opening.slot });
    };

    const forgetPatrol = (opening: Opening, member: Member) => {
      const index = patrolSeats.findIndex((seat) => seat.member === member && seat.block === `${opening.jobId}|${opening.day}` && seat.slot === opening.slot);
      if (index >= 0) patrolSeats.splice(index, 1);
    };

    // Members of the סיור block that ended most recently before this seat starts
    const lastPatrol = (opening: Opening): Member[] => {
      const start = opening.range()?.start;
      if (start == null) return [];
      let bestEnd = -1;
      let bestBlock = '';
      for (const seat of patrolSeats) {
        if (seat.end > start || seat.end < bestEnd) continue;
        bestEnd = seat.end;
        bestBlock = seat.block;
      }
      if (!bestBlock) return [];
      return patrolSeats
        .filter((seat) => seat.block === bestBlock)
        .sort((left, right) => left.slot - right.slot)
        .map((seat) => seat.member);
    };

    // Placement helper function
    const place = (member: Member, opening: Opening, range: NonNullable<ReturnType<Opening['range']>>) => {
      // Credit the member
      member.credit(opening.fairnessJobId, range, opening.requireBreak);

      // Create an assignment for the member
      const assignment = Scheduler.assignmentOf(member, opening);

      placed.push({ member, opening, range, assignment });
      filled.add(Scheduler.slotKey(opening.jobId, opening.day, opening.slot));
      rememberPatrol(member, opening, range.end);
    };

    // Drop a generated placement and free the member
    const unplace = (placement: Placement): void => {
      placement.member.release(placement.opening.fairnessJobId, placement.range);
      const index = placed.indexOf(placement);
      if (index >= 0) placed.splice(index, 1);
      filled.delete(Scheduler.slotKey(placement.opening.jobId, placement.opening.day, placement.opening.slot));
      forgetPatrol(placement.opening, placement.member);
    };

    // Rank members who can take this seat now. No reserve or starve filter.
    const rankedEligible = (opening: Opening, range: EmptyOpening['range']): Member[] => {
      const cohort = availabiltyMap.get(opening.fairnessJobId) ?? [];
      const eligible = Scheduler.eligibleFor(opening, availabiltyMap, eligibility);
      return fairness.rank(cohort, eligible, opening.fairnessJobId, range);
    };

    // True when this member could take the opening if their current seat were released
    const canTakeIfReleased = (placement: Placement, opening: Opening): boolean => {
      placement.member.release(placement.opening.fairnessJobId, placement.range);
      try {
        return Scheduler.eligibleFor(opening, availabiltyMap, eligibility).includes(placement.member);
      } finally {
        placement.member.credit(placement.opening.fairnessJobId, placement.range, placement.opening.requireBreak);
      }
    };

    // Move one placed member onto an empty seat when their old seat can be refilled
    const repairOne = (holes: EmptyOpening[]): boolean => {
      for (let holeIndex = 0; holeIndex < holes.length; holeIndex += 1) {
        const hole = holes[holeIndex];
        const donors = placed.filter((placement) => canTakeIfReleased(placement, hole.opening));
        const uniqueDonors: Member[] = [];
        for (const donor of donors) {
          if (!uniqueDonors.includes(donor.member)) uniqueDonors.push(donor.member);
        }

        const cohort = availabiltyMap.get(hole.opening.fairnessJobId) ?? [];
        const order = fairness.rank(cohort, uniqueDonors, hole.opening.fairnessJobId, hole.range);

        for (const member of order) {
          for (const placement of donors) {
            if (placement.member !== member || placement.opening.preferLastPatrol) continue;

            unplace(placement);
            const replacement = rankedEligible(placement.opening, placement.range).find((candidate) => candidate !== member);
            const stillFree = Scheduler.eligibleFor(hole.opening, availabiltyMap, eligibility).includes(member);

            if (!replacement || !stillFree) {
              place(member, placement.opening, placement.range);
              continue;
            }

            place(replacement, placement.opening, placement.range);
            place(member, hole.opening, hole.range);
            holes.splice(holeIndex, 1);
            return true;
          }
        }
      }

      return false;
    };

    // Starvation helper function
    const starvesLater = (member: Member, opening: Opening, range: NonNullable<ReturnType<Opening['range']>>, index: number) => {
      const before = openings.slice(index + 1).map((later) => Scheduler.eligibleFor(later, availabiltyMap, eligibility).length);
      member.credit(opening.fairnessJobId, range, opening.requireBreak);

      // Check if the member starves later
      const starved = openings.slice(index + 1).some((later, offset) => (
        before[offset] > 0 && Scheduler.eligibleFor(later, availabiltyMap, eligibility).length === 0
      ));

      member.release(opening.fairnessJobId, range);
      return starved;
    };

    // Ranking helper function
    const orderedFor = (opening: Opening, range: NonNullable<ReturnType<Opening['range']>>, index: number) => {
      // Create all eligible members for the opening
      const mappedMembers = availabiltyMap.get(opening.fairnessJobId) ?? [];
      const eligible = Scheduler.eligibleFor(opening, availabiltyMap, eligibility);

      // Rank the members
      let ranked = fairness.rank(mappedMembers, eligible, opening.fairnessJobId, range);

      // Filter the members that are not reserved
      const reserved = ranked.filter((member) => !openings.slice(index + 1).some((later) => {
        const laterKey = Scheduler.slotKey(later.jobId, later.day, later.slot);
        if (filled.has(laterKey)) return false;

        const laterEligible = Scheduler.eligibleFor(later, availabiltyMap, eligibility);
        return laterEligible.length === 1 && laterEligible[0] === member;
      }));

      // Create the pool of members to choose from
      const pool = reserved.length > 0 ? reserved : ranked;

      // Filter the members that will not starve later
      const openLater = pool.filter((member) => !starvesLater(member, opening, range, index));

      return openLater.length > 0 ? openLater : pool;
    };

    // First fill of openings. Flagged seats wait until סיור has been placed.
    const emptyOpenings: EmptyOpening[] = [];
    const fillSeat = (opening: Opening, index: number) => {
      const range = opening.range();
      if (!range) return;

      // Choose the first member from the ranked pool
      let chosen = orderedFor(opening, range, index)[0];

      // Prefer someone from the סיור block that just ended
      if (opening.preferLastPatrol) {
        const taken = new Set(
          placed
            .filter((item) => item.opening.jobId === opening.jobId && item.opening.day === opening.day)
            .map((item) => item.member.name),
        );
        const eligible = Scheduler.eligibleFor(opening, availabiltyMap, eligibility, true);
        const biased = lastPatrol(opening).find((member) => !taken.has(member.name) && eligible.includes(member));
        chosen = biased ?? chosen;
      }

      if (!chosen) {
        console.log('no chosen members for opening', opening.jobName, opening.day, index);
        emptyOpenings.push({ opening, range });
      }
      else place(chosen, opening, range);
    };

    for (const [index, opening] of openings.entries()) {
      if (!opening.preferLastPatrol) fillSeat(opening, index);
    }
    for (const [index, opening] of openings.entries()) {
      if (opening.preferLastPatrol) fillSeat(opening, index);
    }

    // Repair empty openings. Each pass fills one hole, and only when the opened seat is refilled.
    let guard = emptyOpenings.length;
    while (guard > 0 && emptyOpenings.length > 0) {
      guard -= 1;
      if (!repairOne(emptyOpenings)) break;
    }

    return placed.map((item) => item.assignment);
  }

  // Get all members
  private static members(
    users: SchedulerInput['users'], rankIds: ReadonlyMap<string, number>
  ): Member[] {
    const members: Member[] = [];

    // Create the members
    for (const user of users) {
      // Check if the user is schedulable
      const rank = RANKS.find((name) => name === user.rank);
      if (!rank) continue;

      // Get the rank ID
      const rankId = rankIds.get(rank);
      if (rankId === undefined) continue;

      // Create the member object
      const member = new Member({
        name: user.name,
        rank,
        qualifications: user.qualifications,
        statusTimestamp: user.statusTimestamp,
        status: user.status,
        statusHours: user.statusHours,
        statusTomorrow: user.statusTomorrow,
        statusTomorrowHours: user.statusTomorrowHours,
        statusDayAfterTomorrow: user.statusDayAfterTomorrow,
        statusDayAfterTomorrowHours: user.statusDayAfterTomorrowHours,
      }, rankId);
      members.push(member);
    }
    return members;
  }

  // Get sorted array of openings
  private static openSlots(
    jobs: readonly SchedulerJob[],
    horizon: ReadonlySet<string>,
    doneAssignments: readonly SchedulerAssignment[],
  ): Opening[] {
    // Set of keys for filled slots
    const filled = new Set(doneAssignments.map((a) => Scheduler.slotKey(a.jobId, a.day, a.slot)));

    const openings: Opening[] = [];
    for (const job of jobs) {
      const numOfRequiredMembers = Math.max(0, Math.floor(job.minMembers));

      // Iterate over the days
      const days = [...new Set(job.days)].sort();
      for (const day of days) {
        // Check if in the horizon
        if (!horizon.has(day)) continue;

        // Iterate over the slots
        for (let slot = 0; slot < numOfRequiredMembers; slot += 1) {
          // Check if the slot is filled
          const key = Scheduler.slotKey(job.id, day, slot);
          if (filled.has(key)) continue;

          // Create the opening
          openings.push(new Opening(
            job.id,
            job.name,
            day,
            slot,
            job.startHour,
            job.endHour,
            job.minRank,
            job.maxRank,
            job.qualifications,
            job.requireBreak,
            job.fairnessJobId,
            job.preferLastPatrol,
          ));
        }
      }
    }
    return openings;
  }

  // Sort the openings by scarcity
  private static sortOpenings(openings: Opening[], scarcity: ReadonlyMap<string, number>): void {
    openings.sort((open_l, open_r) => {
      // Get the scarcity of the left and right openings
      const scar_l = scarcity.get(Scheduler.slotKey(open_l.jobId, open_l.day, open_l.slot)) ?? 0;
      const scar_r = scarcity.get(Scheduler.slotKey(open_r.jobId, open_r.day, open_r.slot)) ?? 0;

      // If the scarcity is different, sort by scarcity
      if (scar_l !== scar_r) return scar_l - scar_r;

      // If the day is different, sort by day
      if (open_l.day !== open_r.day) return open_l.day < open_r.day ? -1 : 1;

      // If the start hour is different, sort by start hour
      if (open_l.startHour !== open_r.startHour) return open_l.startHour < open_r.startHour ? -1 : 1;

      // If the job name is different, sort by job name
      const name = open_l.jobName.localeCompare(open_r.jobName, 'he');
      if (name !== 0) return name;

      // Last resort: sort by slot
      return open_l.slot - open_r.slot;
    });
  }

  // Credit the done assignments
  private static creditDone(
    members: readonly Member[], jobs: readonly SchedulerJob[],
    doneAssignments: readonly SchedulerAssignment[]
  ): void {
    const memberById = new Map(members.map((member) => [member.name, member]));

    for (const assignment of doneAssignments) {
      // Get the member
      const member = memberById.get(assignment.memberId);
      if (!member) continue;

      // Get the job
      const job = jobs.find((item) => item.id === assignment.jobId);
      if (!job) continue;

      // Get the range
      const range = new Opening(
        job.id, job.name, assignment.day, assignment.slot,
        assignment.startHour || job.startHour,
        assignment.endHour || job.endHour,
        job.minRank, job.maxRank, job.qualifications, job.requireBreak,
        job.fairnessJobId, job.preferLastPatrol,
      ).range();

      // Credit the member
      member.credit(job.fairnessJobId, range, job.requireBreak);
    }
  }

  // Key creator for a slot
  private static slotKey(jobId: string, day: string, slot: number): string {
    return `${jobId}|${day}|${slot}`;
  }

  // Get the horizon of all members
  private static horizonOf(members: readonly Member[]): Set<string> {
    const days = new Set<string>();
    for (const member of members) {
      for (const day of member.horizon) days.add(day);
    }
    return days;
  }

  // Get the scarcity of the slots
  private static slotScarcity(
    members: readonly Member[], openings: readonly Opening[], eligibility: Eligibility,
  ): Map<string, number> {
    const counts = new Map<string, number>();

    // Count the number of members that can perform the openings
    for (const opening of openings) {
      let count = 0;
      for (const member of members)
        if (eligibility.isAllowed(member, opening)) count += 1;

      counts.set(Scheduler.slotKey(opening.jobId, opening.day, opening.slot), count);
    }
    return counts;
  }

  // Generate a map for all members that can perform the missions
  private static availableMembersForJobMap(
    members: readonly Member[], jobs: readonly SchedulerJob[], eligibility: Eligibility,
  ): Map<string, Member[]> {
    const missions = new Map<string, SchedulerJob[]>();

    // Create the missions map
    for (const job of jobs) {
      const list = missions.get(job.fairnessJobId) ?? [];

      list.push(job);
      missions.set(job.fairnessJobId, list);
    }

    // Create available members for each mission
    const availableMape = new Map<string, Member[]>();
    for (const [jobId, list] of missions) {
      // Filter the members that can't perform the mission
      const memberFiltered = members.filter((member) => {
        const memberCanPerform = list.some((mission) => (
          eligibility.canPerform(member, mission.minRank, mission.maxRank, mission.qualifications)
        ));

        return member.inMiluim && memberCanPerform;
      });

      availableMape.set(jobId, memberFiltered);
    }

    return availableMape;
  }
}
