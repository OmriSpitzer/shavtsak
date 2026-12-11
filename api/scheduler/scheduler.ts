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

const BIAS_JOB_NAME = "כרמל ב'";
const BIAS_JOB_BEFORE = 'סיור - בוקר';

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
    return Scheduler.fill(openings, availabilityMap, eligibility, fairness);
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
  ): ScheduledAssignment[] {
    // Array of placed members
    const placed: Placement[] = [];

    // Set of filled slots
    const filled = new Set<string>();

    // Set of biased members
    const biasedMembers: Member[] = [];

    // Placement helper function
    const place = (member: Member, opening: Opening, range: NonNullable<ReturnType<Opening['range']>>) => {
      // Credit the member
      member.credit(opening.fairnessJobId, range, opening.requireBreak);

      // Create an assignment for the member
      const assignment = Scheduler.assignmentOf(member, opening);

      placed.push({ member, opening, range, assignment });
      filled.add(Scheduler.slotKey(opening.jobId, opening.day, opening.slot));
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

    // First fill of openings
    let emptyOpenings = [];
    for (const [index, opening] of openings.entries()) {
      const range = opening.range();
      if (!range) continue;

      // Choose the first member from the ranked pool
      let chosen = orderedFor(opening, range, index)[0];

      // Biased members
      if (opening.jobName === BIAS_JOB_NAME) {
        const eligible = Scheduler.eligibleFor(
          opening,
          availabiltyMap,
          eligibility,
          true,
        );

        // Set of already assigned members
        const alreadyAssigned = new Set(
          placed.filter((i) => i.opening.jobId === opening.jobId && i.opening.day === opening.day).map((i) => i.member.name),
        );

        // Find the biased choice
        const biasedChoice = biasedMembers.find((m) => eligible.includes(m) && !alreadyAssigned.has(m.name));

        // Set the chosen member
        chosen = biasedChoice ?? chosen;
      }

      if (!chosen) {
        console.log('no chosen members for opening', opening.jobName, opening.day, index);
        emptyOpenings.push({ opening, range, index });
      }
      else {
        place(chosen, opening, range);

        // Biased members
        if (opening.jobName === BIAS_JOB_BEFORE)
          biasedMembers.push(chosen);
      }
    }

    // Repair empty openings
    let isChanged = true;
    while (isChanged && emptyOpenings.length > 0) {
      isChanged = false;

      // ---------------------------------------------------------------------------------------------------------------------
      // ---------------------------------------------------------------------------------------------------------------------
      // TODO: Try to replace an empty opening with an assaigned member
      // ---------------------------------------------------------------------------------------------------------------------
      // ---------------------------------------------------------------------------------------------------------------------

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
      const numOfRequiredMembers = Math.max(0, Math.floor(job.requiredMembers));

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
        job.id, job.name, assignment.day, assignment.slot, job.startHour,
        job.endHour, job.minRank, job.maxRank, job.qualifications, job.requireBreak,
        job.fairnessJobId,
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
