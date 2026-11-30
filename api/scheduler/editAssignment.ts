import { RANKS, scheduledDays, type DayStatus, type Rank } from '../../shared/systemTypes.tsx';
import { Assignment, assignmentIsDone } from '../db/assignments.ts';
import { Job } from '../db/jobs.ts';
import { MilitaryRank } from '../db/militaryRanks.ts';
import { TransitionHours } from '../db/transitionHours.ts';
import { User } from '../db/users.ts';
import { DEFAULT_ASSIGNMENT_WEIGHT } from './constants.tsx';
import { Eligibility, type ScheduleWindow } from './eligibility.ts';
import { Member } from './member.ts';
import { Opening } from './opening.ts';
import { rankLevels, type SchedulerRank } from './scheduler.ts';

export class AssignmentEditError extends Error {}

type StoredJob = {
  _id: unknown
  name: string
  startDate?: string
  endDate?: string
  weekdays?: number[]
  days?: string[]
  startHour: string
  endHour: string
  minRank: string
  maxRank: string
  qualifications?: string[]
};

type StoredUser = {
  u_id: string
  name: string
  rank: string | null
  qualifications?: string[]
  days?: unknown
  home?: { start: Date | string, end: Date | string }[]
};

type StoredAssignment = {
  _id: unknown
  memberId: string
  jobId: string
  day: string
  slot: number
};

type EditContext = {
  jobs: StoredJob[]
  users: StoredUser[]
  assignments: StoredAssignment[]
  rankIds: Map<string, number>
  window: ScheduleWindow | null
  periodDays: string[]
};

function dateKey(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function readDays(value: unknown): Record<string, DayStatus> {
  const source = value instanceof Map ? [...value.entries()] : Object.entries(value ?? {});
  const days: Record<string, DayStatus> = {};
  for (const [key, status] of source) {
    if (status === 'home' || status === 'miluim') days[String(key)] = status;
  }
  return days;
}

function isRank(value: string | null): value is Rank {
  return !!value && (RANKS as readonly string[]).includes(value);
}

async function loadContext(): Promise<EditContext> {
  const [users, jobs, ranks, windows, assignments] = await Promise.all([
    User.find().lean<StoredUser[]>(),
    Job.find().lean<StoredJob[]>(),
    MilitaryRank.find().lean<{ name: string, rank_id: number }[]>(),
    TransitionHours.find().limit(1).lean(),
    Assignment.find().lean<StoredAssignment[]>(),
  ]);
  const saved = windows[0];
  const window: ScheduleWindow | null = saved
    ? {
      homeMaxWorkTime: saved.homeMaxWorkTime,
      miluimMinWorkTime: saved.miluimMinWorkTime,
      startDate: dateKey(saved.startDate),
      endDate: dateKey(saved.endDate),
    }
    : null;
  const catalog: SchedulerRank[] = ranks.map((rank) => ({ name: rank.name, rankId: rank.rank_id }));
  const days = new Set<string>();
  for (const job of jobs) {
    for (const day of scheduledDays(job)) {
      if (!window || (day >= window.startDate && day <= window.endDate)) days.add(day);
    }
  }
  return {
    jobs,
    users,
    assignments,
    rankIds: rankLevels(catalog),
    window,
    periodDays: [...days].sort(),
  };
}

function toMember(user: StoredUser, rankIds: ReadonlyMap<string, number>): Member | null {
  if (!isRank(user.rank)) return null;
  const rankId = rankIds.get(user.rank);
  if (rankId === undefined) return null;
  return new Member(
    user.u_id,
    user.name,
    user.rank,
    rankId,
    user.qualifications ?? [],
    readDays(user.days),
    (user.home ?? []).map((stretch) => ({ start: dateKey(stretch.start), end: dateKey(stretch.end) })),
    DEFAULT_ASSIGNMENT_WEIGHT,
  );
}

function openingFor(job: StoredJob, day: string, slot: number): Opening {
  return new Opening(
    String(job._id),
    job.name,
    day,
    slot,
    job.startHour,
    job.endHour,
    job.minRank,
    job.maxRank,
    job.qualifications ?? [],
  );
}

function creditOthers(member: Member, context: EditContext, skipId: string | null): void {
  for (const assignment of context.assignments) {
    if (assignment.memberId !== member.uId || String(assignment._id) === skipId) continue;
    const job = context.jobs.find((item) => String(item._id) === assignment.jobId);
    member.credit(job ? openingFor(job, assignment.day, assignment.slot).range() : null);
  }
}

function assertEligible(member: Member, opening: Opening, context: EditContext): DayStatus {
  const eligibility = new Eligibility(context.rankIds, context.window, context.periodDays);
  const dayStatus = member.days[opening.day];
  if (!eligibility.allows(member, opening) || (dayStatus !== 'home' && dayStatus !== 'miluim')) {
    throw new AssignmentEditError('המשתמש לא עומד בתנאי השיבוץ');
  }
  return dayStatus;
}

export async function insertAssignment(input: { jobId: string, day: string, memberId: string }): Promise<void> {
  const context = await loadContext();
  const job = context.jobs.find((item) => String(item._id) === input.jobId);
  if (!job) throw new AssignmentEditError('המשימה לא נמצאה');
  if (!scheduledDays(job).includes(input.day)) throw new AssignmentEditError('המשימה לא רצה ביום זה');
  const user = context.users.find((item) => item.u_id === input.memberId);
  const member = user ? toMember(user, context.rankIds) : null;
  if (!member) throw new AssignmentEditError('המשתמש לא עומד בתנאי השיבוץ');
  creditOthers(member, context, null);
  const used = context.assignments
    .filter((item) => item.jobId === input.jobId && item.day === input.day)
    .map((item) => item.slot);
  const slot = used.length === 0 ? 0 : Math.max(...used) + 1;
  const opening = openingFor(job, input.day, slot);
  const dayStatus = assertEligible(member, opening, context);
  await Assignment.create({
    memberId: member.uId,
    jobId: input.jobId,
    day: input.day,
    slot,
    eligibilitySnapshot: {
      rank: member.rank,
      qualifications: [...member.qualifications],
      dayStatus,
      weight: DEFAULT_ASSIGNMENT_WEIGHT,
    },
    done: assignmentIsDone(member.uId, input.day, job.startHour, job.endHour),
  });
}

export async function changeAssignment(id: string, memberId: string): Promise<void> {
  const context = await loadContext();
  const current = context.assignments.find((item) => String(item._id) === id);
  if (!current) throw new AssignmentEditError('השיבוץ לא נמצא');
  const job = context.jobs.find((item) => String(item._id) === current.jobId);
  if (!job) throw new AssignmentEditError('המשימה לא נמצאה');
  const user = context.users.find((item) => item.u_id === memberId);
  const member = user ? toMember(user, context.rankIds) : null;
  if (!member) throw new AssignmentEditError('המשתמש לא עומד בתנאי השיבוץ');
  creditOthers(member, context, id);
  const opening = openingFor(job, current.day, current.slot);
  const dayStatus = assertEligible(member, opening, context);
  await Assignment.updateOne({ _id: current._id }, {
    $set: {
      memberId: member.uId,
      eligibilitySnapshot: {
        rank: member.rank,
        qualifications: [...member.qualifications],
        dayStatus,
        weight: DEFAULT_ASSIGNMENT_WEIGHT,
      },
      done: assignmentIsDone(member.uId, current.day, job.startHour, job.endHour),
    },
  });
}

export async function removeAssignment(id: string): Promise<void> {
  const removed = await Assignment.findByIdAndDelete(id);
  if (!removed) throw new AssignmentEditError('השיבוץ לא נמצא');
}
