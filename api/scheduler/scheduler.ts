import { RANKS } from '../../shared/systemTypes.tsx';
import { rankLevels } from '../globals.ts';
import { HEBREW_COLLATION } from './constants.tsx';
import { Eligibility } from './eligibility.ts';
import { Fairness } from './fairness.ts';
import { Member } from './member.ts';
import { Opening } from './opening.ts';
import type {
  ScheduledAssignment, SchedulerAssignment, SchedulerInput, SchedulerJob,
} from './types.ts';

// Scheduler class
export class Scheduler {
  // Create a new schedule
  static create(input: SchedulerInput): ScheduledAssignment[] {
    const rankIds = rankLevels(input.ranks);
    const members = Scheduler.members(input.users, rankIds);
    const eligibility = new Eligibility(rankIds);
    const horizon = Scheduler.horizonOf(members);
    const openings = Scheduler.openSlots(input.jobs, horizon, input.doneAssignments);
    const fairness = new Fairness();
    const cohorts = Scheduler.cohorts(members, input.jobs, eligibility);

    // Credit the done assignments
    Scheduler.creditDone(members, input.jobs, input.doneAssignments);
    const scarcity = Scheduler.scarcity(members, openings, eligibility);
    Scheduler.sortOpenings(openings, scarcity);

    // Create the schedule
    return Scheduler.fill(openings, cohorts, eligibility, fairness);
  }

  private static eligibleFor(
    opening: Opening,
    cohorts: ReadonlyMap<string, Member[]>,
    eligibility: Eligibility,
  ): Member[] {
    const cohort = cohorts.get(opening.fairnessJobId) ?? [];
    return cohort.filter((member) => eligibility.isAllowed(member, opening) && member.dutyStatus(opening.day) === 'miluim');
  }

  private static assignmentOf(member: Member, opening: Opening): ScheduledAssignment {
    const dayStatus = member.dutyStatus(opening.day) ?? 'miluim';
    return {
      memberId: member.name,
      jobId: opening.jobId,
      day: opening.day,
      slot: opening.slot,
      done: false,
      eligibilitySnapshot: {
        rank: member.rank,
        qualifications: [...member.qualifications],
        dayStatus,
        weight: member.weight,
      },
    };
  }

  private static fill(
    openings: readonly Opening[],
    cohorts: ReadonlyMap<string, Member[]>,
    eligibility: Eligibility,
    fairness: Fairness,
  ): ScheduledAssignment[] {
    type Placement = { member: Member, opening: Opening, range: NonNullable<ReturnType<Opening['range']>>, assignment: ScheduledAssignment };
    const placed: Placement[] = [];
    const filled = new Set<string>();

    const place = (member: Member, opening: Opening, range: NonNullable<ReturnType<Opening['range']>>) => {
      member.take(opening.fairnessJobId, range, opening.requireBreak);
      const assignment = Scheduler.assignmentOf(member, opening);
      placed.push({ member, opening, range, assignment });
      filled.add(Scheduler.slotKey(opening.jobId, opening.day, opening.slot));
    };

    const starvesLater = (member: Member, opening: Opening, range: NonNullable<ReturnType<Opening['range']>>, index: number) => {
      const before = openings.slice(index + 1).map((later) => Scheduler.eligibleFor(later, cohorts, eligibility).length);
      member.take(opening.fairnessJobId, range, opening.requireBreak);
      const starved = openings.slice(index + 1).some((later, offset) => (
        before[offset] > 0 && Scheduler.eligibleFor(later, cohorts, eligibility).length === 0
      ));
      member.release(opening.fairnessJobId, range);
      return starved;
    };

    const orderedFor = (opening: Opening, range: NonNullable<ReturnType<Opening['range']>>, index: number) => {
      const cohort = cohorts.get(opening.fairnessJobId) ?? [];
      const eligible = Scheduler.eligibleFor(opening, cohorts, eligibility);
      const ranked = fairness.rank(cohort, eligible, opening.fairnessJobId, range);
      const reserved = ranked.filter((member) => !openings.slice(index + 1).some((later) => {
        if (filled.has(Scheduler.slotKey(later.jobId, later.day, later.slot))) return false;
        const laterEligible = Scheduler.eligibleFor(later, cohorts, eligibility);
        return laterEligible.length === 1 && laterEligible[0] === member;
      }));
      const pool = reserved.length > 0 ? reserved : ranked;
      const openLater = pool.filter((member) => !starvesLater(member, opening, range, index));
      return openLater.length > 0 ? openLater : pool;
    };

    for (const [index, opening] of openings.entries()) {
      const range = opening.range();
      if (!range) continue;
      const chosen = orderedFor(opening, range, index)[0];
      if (!chosen) {
        if (index < 8 || opening.jobName.includes('מפקד סיור צפוני')) console.log('skip', opening.jobName, opening.day, index, Scheduler.eligibleFor(opening, cohorts, eligibility).length);
        continue;
      }
      if (index < 8 || opening.jobName.includes('מפקד סיור צפוני')) console.log('take', opening.jobName, opening.day, index, chosen.name);
      place(chosen, opening, range);
    }

    let changed = true;
    let guard = 0;
    while (changed && guard < openings.length * openings.length) {
      changed = false;
      guard += 1;
      for (const [index, opening] of openings.entries()) {
        const key = Scheduler.slotKey(opening.jobId, opening.day, opening.slot);
        if (filled.has(key)) continue;
        const range = opening.range();
        if (!range) continue;

        const direct = orderedFor(opening, range, index)[0];
        if (direct) {
          place(direct, opening, range);
          changed = true;
          continue;
        }

        let repaired = false;
        for (let seat = 0; seat < placed.length && !repaired; seat += 1) {
          const held = placed[seat];
          held.member.release(held.opening.fairnessJobId, held.range);
          const taker = orderedFor(opening, range, index)[0];
          if (!taker) {
            held.member.take(held.opening.fairnessJobId, held.range, held.opening.requireBreak);
            continue;
          }
          taker.take(opening.fairnessJobId, range, opening.requireBreak);
          const refill = fairness.rank(
            cohorts.get(held.opening.fairnessJobId) ?? [],
            Scheduler.eligibleFor(held.opening, cohorts, eligibility),
            held.opening.fairnessJobId,
            held.range,
          )[0];
          if (!refill) {
            taker.release(opening.fairnessJobId, range);
            held.member.take(held.opening.fairnessJobId, held.range, held.opening.requireBreak);
            continue;
          }
          refill.take(held.opening.fairnessJobId, held.range, held.opening.requireBreak);
          placed[seat] = {
            member: refill,
            opening: held.opening,
            range: held.range,
            assignment: Scheduler.assignmentOf(refill, held.opening),
          };
          const assignment = Scheduler.assignmentOf(taker, opening);
          placed.push({ member: taker, opening, range, assignment });
          filled.add(key);
          repaired = true;
          changed = true;
        }
      }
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
      if (!Scheduler.hasTimestamp(user.statusTimestamp)) continue;

      // Create the member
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
    const filled = new Set(doneAssignments.map((assignment) => Scheduler.slotKey(assignment.jobId, assignment.day, assignment.slot)));

    const openings: Opening[] = [];
    for (const job of jobs) {
      const numOfRequiredMembers = Math.max(0, Math.floor(job.requiredMembers));

      // Iterate over the days
      const days = [...new Set(job.days)].sort();
      for (const day of days) {
        // Check if the day is one of the given status days
        if (!horizon.has(day)) continue;

        // Iterate over the slots
        for (let slot = 0; slot < numOfRequiredMembers; slot += 1) {
          // Check if the slot is filled
          if (filled.has(Scheduler.slotKey(job.id, day, slot))) continue;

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

  // Sort the openings
  private static sortOpenings(openings: Opening[], scarcity: ReadonlyMap<string, number>): void {
    openings.sort((left, right) => {
      const leftScarcity = scarcity.get(Scheduler.slotKey(left.jobId, left.day, left.slot)) ?? 0;
      const rightScarcity = scarcity.get(Scheduler.slotKey(right.jobId, right.day, right.slot)) ?? 0;
      if (leftScarcity !== rightScarcity) return leftScarcity - rightScarcity;
      if (left.day !== right.day) return left.day < right.day ? -1 : 1;
      if (left.startHour !== right.startHour) return left.startHour < right.startHour ? -1 : 1;
      const name = left.jobName.localeCompare(right.jobName, HEBREW_COLLATION);
      if (name !== 0) return name;
      return left.slot - right.slot;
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

  private static horizonOf(members: readonly Member[]): Set<string> {
    const days = new Set<string>();
    for (const member of members) {
      for (const day of member.horizon) days.add(day);
    }
    return days;
  }

  private static hasTimestamp(timestamp: Date | string | null): boolean {
    if (timestamp == null || timestamp === '') return false;
    const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
    return !Number.isNaN(date.getTime());
  }

  private static scarcity(
    members: readonly Member[], openings: readonly Opening[], eligibility: Eligibility,
  ): Map<string, number> {
    const counts = new Map<string, number>();
    for (const opening of openings) {
      let count = 0;
      for (const member of members) {
        if (eligibility.isAllowed(member, opening)) count += 1;
      }
      counts.set(Scheduler.slotKey(opening.jobId, opening.day, opening.slot), count);
    }
    return counts;
  }

  private static cohorts(
    members: readonly Member[], jobs: readonly SchedulerJob[], eligibility: Eligibility,
  ): Map<string, Member[]> {
    const missions = new Map<string, SchedulerJob[]>();
    for (const job of jobs) {
      const list = missions.get(job.fairnessJobId) ?? [];
      list.push(job);
      missions.set(job.fairnessJobId, list);
    }
    const cohorts = new Map<string, Member[]>();
    for (const [jobId, list] of missions) {
      cohorts.set(jobId, members.filter((member) => member.inMiluim && list.some((mission) => (
        eligibility.canPerform(member, mission.minRank, mission.maxRank, mission.qualifications)
      ))));
    }
    return cohorts;
  }
}
