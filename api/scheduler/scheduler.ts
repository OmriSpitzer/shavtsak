import { RANKS, type DayStatus, type EligibilitySnapshot, type Rank, type UserType } from '../../shared/systemTypes.tsx';
import { DEFAULT_ASSIGNMENT_WEIGHT, HEBREW_COLLATION, SCHEDULABLE_USER_TYPES } from './constants.tsx';
import { Eligibility, type ScheduleWindow } from './eligibility.ts';
import { Fairness } from './fairness.ts';
import { Member } from './member.ts';
import { Opening } from './opening.ts';

export type SchedulerUser = {
  uId: string
  name: string
  type: UserType
  rank: string | null
  qualifications: string[]
  days: Record<string, DayStatus>
  home: { start: string; end: string }[]
};

export type SchedulerJob = {
  id: string
  name: string
  days: string[]
  requiredMembers: number
  startHour: string
  endHour: string
  minRank: string
  maxRank: string
  qualifications: string[]
};

export type SchedulerAssignment = {
  memberId: string
  jobId: string
  day: string
  slot: number
  done: boolean
};

export type SchedulerRank = {
  name: string
  rankId: number
};

export type SchedulerInput = {
  users: SchedulerUser[]
  jobs: SchedulerJob[]
  ranks: SchedulerRank[]
  window: ScheduleWindow | null
  doneAssignments: SchedulerAssignment[]
};

export type ScheduledAssignment = {
  memberId: string
  jobId: string
  day: string
  slot: number
  done: false
  eligibilitySnapshot: EligibilitySnapshot
};

function isRank(value: string | null): value is Rank {
  return !!value && (RANKS as readonly string[]).includes(value);
}

function slotKey(jobId: string, day: string, slot: number): string {
  return `${jobId}|${day}|${slot}`;
}

// Builds the open schedule. Done assignments stay fixed and count toward the mean.
export class Scheduler {
  private readonly members: Member[];
  private readonly openings: Opening[];
  private readonly eligibility: Eligibility;
  private readonly fairness = new Fairness();

  constructor(input: SchedulerInput) {
    const rankIds = rankLevels(input.ranks);
    const periodDays = periodOf(input.jobs, input.window);
    this.members = input.users.flatMap((user) => {
      if (!(SCHEDULABLE_USER_TYPES as readonly number[]).includes(user.type) || !isRank(user.rank)) return [];
      const rankId = rankIds.get(user.rank);
      if (rankId === undefined) return [];
      return [new Member(
        user.uId,
        user.name,
        user.rank,
        rankId,
        user.qualifications,
        user.days,
        user.home,
        DEFAULT_ASSIGNMENT_WEIGHT,
      )];
    });
    this.eligibility = new Eligibility(rankIds, input.window, periodDays);
    this.openings = openSlots(input.jobs, input.window, input.doneAssignments);
    this.creditDone(input.jobs, input.doneAssignments);
  }

  create(): ScheduledAssignment[] {
    const created: ScheduledAssignment[] = [];
    for (const opening of this.openings) {
      const eligible = this.members.filter((member) => this.eligibility.allows(member, opening));
      const chosen = this.fairness.choose(this.members, eligible);
      const range = opening.range();
      const dayStatus = chosen?.days[opening.day];
      if (!chosen || !range || (dayStatus !== 'home' && dayStatus !== 'miluim')) continue;
      chosen.take(range);
      created.push({
        memberId: chosen.uId,
        jobId: opening.jobId,
        day: opening.day,
        slot: opening.slot,
        done: false,
        eligibilitySnapshot: {
          rank: chosen.rank,
          qualifications: [...chosen.qualifications],
          dayStatus,
          weight: chosen.weight,
        },
      });
    }
    return created;
  }

  private creditDone(jobs: readonly SchedulerJob[], doneAssignments: readonly SchedulerAssignment[]): void {
    const byId = new Map(this.members.map((member) => [member.uId, member]));
    for (const assignment of doneAssignments) {
      const member = byId.get(assignment.memberId);
      if (!member) continue;
      const job = jobs.find((item) => item.id === assignment.jobId);
      const range = job
        ? new Opening(job.id, job.name, assignment.day, assignment.slot, job.startHour, job.endHour, job.minRank, job.maxRank, job.qualifications).range()
        : null;
      member.credit(range);
    }
  }
}

// The four fixed ranks keep their sort order. A military-rank row replaces that level.
export function rankLevels(ranks: readonly SchedulerRank[]): Map<string, number> {
  const levels = new Map<string, number>(RANKS.map((name, index) => [name, index + 1]));
  for (const rank of ranks) {
    const name = rank.name.trim();
    if (name) levels.set(name, rank.rankId);
  }
  return levels;
}

function periodOf(jobs: readonly SchedulerJob[], window: ScheduleWindow | null): string[] {
  const days = new Set<string>();
  for (const job of jobs) {
    for (const day of job.days) {
      if (!window || (day >= window.startDate && day <= window.endDate)) days.add(day);
    }
  }
  return [...days].sort();
}

function openSlots(
  jobs: readonly SchedulerJob[],
  window: ScheduleWindow | null,
  doneAssignments: readonly SchedulerAssignment[],
): Opening[] {
  const filled = new Set(doneAssignments.map((assignment) => slotKey(assignment.jobId, assignment.day, assignment.slot)));
  const openings: Opening[] = [];
  for (const job of jobs) {
    const places = Math.max(0, Math.floor(job.requiredMembers));
    for (const day of [...new Set(job.days)].sort()) {
      if (window && (day < window.startDate || day > window.endDate)) continue;
      for (let slot = 0; slot < places; slot += 1) {
        if (filled.has(slotKey(job.id, day, slot))) continue;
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
        ));
      }
    }
  }
  openings.sort((left, right) => {
    if (left.day !== right.day) return left.day < right.day ? -1 : 1;
    if (left.startHour !== right.startHour) return left.startHour < right.startHour ? -1 : 1;
    const name = left.jobName.localeCompare(right.jobName, HEBREW_COLLATION);
    if (name !== 0) return name;
    return left.slot - right.slot;
  });
  return openings;
}
