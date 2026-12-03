import { RANKS } from '../../shared/systemTypes.tsx';
import { rankLevels } from '../globals.ts';
import { HEBREW_COLLATION, SCHEDULABLE_USER_TYPES } from './constants.tsx';
import { Eligibility } from './eligibility.ts';
import { Fairness } from './fairness.ts';
import { Member } from './member.ts';
import { Opening } from './opening.ts';
import type {
  ScheduledAssignment, ScheduleWindow, SchedulerAssignment, SchedulerInput,
  SchedulerJob
} from './types.ts';

// Scheduler class
export class Scheduler {
  // Create a new schedule
  static create(input: SchedulerInput): ScheduledAssignment[] {
    const rankIds = rankLevels(input.ranks);
    const members = Scheduler.members(input.users, rankIds);
    const eligibility = new Eligibility(rankIds, input.window, Scheduler.periodOf(input.jobs, input.window));
    const openings = Scheduler.openSlots(input.jobs, input.window, input.doneAssignments);
    const fairness = new Fairness();

    // Credit the done assignments
    Scheduler.creditDone(members, input.jobs, input.doneAssignments);

    // Create the schedule
    const created: ScheduledAssignment[] = [];
    for (const opening of openings) {
      // Get the eligible members
      const eligible = members.filter((member) => eligibility.isAllowed(member, opening));

      // Choose the member
      const chosen = fairness.choose(members, eligible);

      // Check if the member is eligible
      const range = opening.range();
      const dayStatus = chosen?.days[opening.day];
      if (!chosen || !range || (dayStatus !== 'home' && dayStatus !== 'miluim')) continue;

      // Assigne to the member
      chosen.take(range);

      // Add the assignment to the schedule
      const snapshot = {
        rank: chosen.rank,
        qualifications: [...chosen.qualifications],
        dayStatus,
        weight: chosen.weight,
      };
      const assignment: ScheduledAssignment = {
        memberId: chosen.uId,
        jobId: opening.jobId,
        day: opening.day,
        slot: opening.slot,
        done: false,
        eligibilitySnapshot: snapshot,
      };
      created.push(assignment);
    }
    return created;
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
      if (!(SCHEDULABLE_USER_TYPES as readonly number[]).includes(user.type) || !rank) continue;

      // Get the rank ID
      const rankId = rankIds.get(rank);
      if (rankId === undefined) continue;

      // Create the member
      const member = new Member({
        uId: user.uId,
        mId: user.mId,
        name: user.name,
        type: user.type,
        rank,
        qualifications: user.qualifications,
        days: user.days,
        home: user.home,
      }, rankId);
      members.push(member);
    }
    return members;
  }

  // Get sorted array of openings
  private static openSlots(
    jobs: readonly SchedulerJob[],
    window: ScheduleWindow | null,
    doneAssignments: readonly SchedulerAssignment[],
  ): Opening[] {
    // Set of keys for filled slots
    const filled = new Set(doneAssignments.map((assignment) => Scheduler.slotKey(assignment.jobId, assignment.day, assignment.slot)));

    let openings: Opening[] = [];
    for (const job of jobs) {
      const numOfRequiredMembers = Math.max(0, Math.floor(job.requiredMembers));

      // Iterate over the days
      const days = [...new Set(job.days)].sort();
      for (const day of days) {
        // Check if the day is within the window
        if (window && (day < window.startDate || day > window.endDate)) continue;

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
          ));
        }
      }
    }

    // Sort the openings
    Scheduler.sortOpenings(openings);
    return openings;
  }

  // Sort the openings
  private static sortOpenings(openings: Opening[]): void {
    openings.sort((left, right) => {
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
    const memberById = new Map(members.map((member) => [member.uId, member]));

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
        job.endHour, job.minRank, job.maxRank, job.qualifications, job.requireBreak
      ).range()

      // Credit the member
      member.credit(range);
    }
  }

  // Key creator for a slot
  private static slotKey(jobId: string, day: string, slot: number): string {
    return `${jobId}|${day}|${slot}`;
  }

  private static periodOf(jobs: readonly SchedulerJob[], window: ScheduleWindow | null): string[] {
    const days = new Set<string>();
    for (const job of jobs) {
      for (const day of job.days) {
        if (!window || (day >= window.startDate && day <= window.endDate)) days.add(day);
      }
    }
    return [...days].sort();
  }
}



