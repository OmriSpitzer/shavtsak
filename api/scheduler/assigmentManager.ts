import { RANKS, scheduledDays, type DayStatus, type Rank } from '../../shared/systemTypes.tsx';
import { Assignment, AssignmentSchema, assignmentIsDone } from '../db/assignments.ts';
import { JobSchema } from '../db/jobs.ts';
import { MilitaryRank } from '../db/militaryRanks.ts';
import { TransitionHours } from '../db/transitionHours.ts';
import { User } from '../db/users.ts';
import { rankLevels } from '../globals.ts';
import { DEFAULT_ASSIGNMENT_WEIGHT } from './constants.tsx';
import { Eligibility } from './eligibility.ts';
import { Member } from './member.ts';
import { Opening } from './opening.ts';
import type { EditContext, ScheduleWindow, SchedulerRank, StoredAssignment, StoredJob, StoredUser } from './types.ts';

// Assignment edit error class
export class AssignmentEditError extends Error {}

// Assignment manager class
export class AssignmentManager {
  // Insert an assignment
  static async insert(input: { jobId: string, day: string, memberId: string }): Promise<void> {
    const context = await AssignmentManager.loadContext();
    const job = context.jobs.find((item) => String(item._id) === input.jobId);
    if (!job) throw new AssignmentEditError('המשימה לא נמצאה');
    if (!scheduledDays(job).includes(input.day)) throw new AssignmentEditError('המשימה לא רצה ביום זה');
    const user = context.users.find((item) => item.u_id === input.memberId);
    const member = user ? AssignmentManager.toMember(user, context.rankIds) : null;
    if (!member) throw new AssignmentEditError('המשתמש לא עומד בתנאי השיבוץ');
    AssignmentManager.creditOthers(member, context, null);
    const used = context.assignments
      .filter((item) => item.jobId === input.jobId && item.day === input.day)
      .map((item) => item.slot);
    const slot = used.length === 0 ? 0 : Math.max(...used) + 1;
    const opening = AssignmentManager.openingFor(job, input.day, slot);
    const dayStatus = AssignmentManager.assertEligible(member, opening, context);
    const assignment = new Assignment({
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
    await AssignmentSchema.create(assignment.toDocument());
  }

  // Change an assignment
  static async change(id: string, memberId: string): Promise<void> {
    const context = await AssignmentManager.loadContext();
    const current = context.assignments.find((item) => String(item._id) === id);
    if (!current) throw new AssignmentEditError('השיבוץ לא נמצא');
    const job = context.jobs.find((item) => String(item._id) === current.jobId);
    if (!job) throw new AssignmentEditError('המשימה לא נמצאה');
    const user = context.users.find((item) => item.u_id === memberId);
    const member = user ? AssignmentManager.toMember(user, context.rankIds) : null;
    if (!member) throw new AssignmentEditError('המשתמש לא עומד בתנאי השיבוץ');
    AssignmentManager.creditOthers(member, context, id);
    const opening = AssignmentManager.openingFor(job, current.day, current.slot);
    const dayStatus = AssignmentManager.assertEligible(member, opening, context);
    const assignment = new Assignment({
      memberId: member.uId,
      jobId: current.jobId,
      day: current.day,
      slot: current.slot,
      eligibilitySnapshot: {
        rank: member.rank,
        qualifications: [...member.qualifications],
        dayStatus,
        weight: DEFAULT_ASSIGNMENT_WEIGHT,
      },
      done: assignmentIsDone(member.uId, current.day, job.startHour, job.endHour),
    });
    await AssignmentSchema.updateOne({ _id: current._id }, { $set: assignment.toDocument() });
  }

  // Remove an assignment
  static async remove(id: string): Promise<void> {
    const removed = await AssignmentSchema.findByIdAndDelete(id);
    if (!removed) throw new AssignmentEditError('השיבוץ לא נמצא');
  }

  // Load the context
  private static async loadContext(): Promise<EditContext> {
    const [users, jobs, ranks, windows, assignments] = await Promise.all([
      User.find().lean<StoredUser[]>(),
      JobSchema.find().lean<StoredJob[]>(),
      MilitaryRank.find().lean<{ name: string, rank_id: number }[]>(),
      TransitionHours.find().limit(1).lean(),
      AssignmentSchema.find().lean<StoredAssignment[]>(),
    ]);
    const saved = windows[0];
    const window: ScheduleWindow | null = saved
      ? {
        homeMaxWorkTime: saved.homeMaxWorkTime,
        miluimMinWorkTime: saved.miluimMinWorkTime,
        startDate: AssignmentManager.dateKey(saved.startDate),
        endDate: AssignmentManager.dateKey(saved.endDate),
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

  // Convert a stored user to a member
  private static toMember(user: StoredUser, rankIds: ReadonlyMap<string, number>): Member | null {
    if (!AssignmentManager.isRank(user.rank)) return null;
    const rankId = rankIds.get(user.rank);
    if (rankId === undefined) return null;
    return new Member({
      uId: user.u_id,
      mId: user.m_id,
      name: user.name,
      type: user.type,
      rank: user.rank,
      qualifications: user.qualifications ?? [],
      days: AssignmentManager.readDays(user.days),
      home: (user.home ?? []).map((stretch) => ({ start: AssignmentManager.dateKey(stretch.start), end: AssignmentManager.dateKey(stretch.end) })),
    }, rankId);
  }

  // Convert a stored job to an opening
  private static openingFor(job: StoredJob, day: string, slot: number): Opening {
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
      job.requireBreak !== false,
    );
  }

  // Credit other assignments
  private static creditOthers(member: Member, context: EditContext, skipId: string | null): void {
    for (const assignment of context.assignments) {
      if (assignment.memberId !== member.uId || String(assignment._id) === skipId) continue;
      const job = context.jobs.find((item) => String(item._id) === assignment.jobId);
      member.credit(job ? AssignmentManager.openingFor(job, assignment.day, assignment.slot).range() : null);
    }
  }

  // Assert eligibility
  private static assertEligible(member: Member, opening: Opening, context: EditContext): DayStatus {
    const eligibility = new Eligibility(context.rankIds, context.window, context.periodDays);
    const dayStatus = member.days[opening.day];
    if (!eligibility.isAllowed(member, opening) || (dayStatus !== 'home' && dayStatus !== 'miluim')) {
      throw new AssignmentEditError('המשתמש לא עומד בתנאי השיבוץ');
    }
    return dayStatus;
  }

  // Convert a date to a key
  private static dateKey(value: Date | string): string {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Read days
  private static readDays(value: unknown): Record<string, DayStatus> {
    const source = value instanceof Map ? [...value.entries()] : Object.entries(value ?? {});
    const days: Record<string, DayStatus> = {};
    for (const [key, status] of source) {
      if (status === 'home' || status === 'miluim') days[String(key)] = status;
    }
    return days;
  }

  // Check if a value is a rank
  private static isRank(value: string | null): value is Rank {
    return !!value && (RANKS as readonly string[]).includes(value);
  }
}
