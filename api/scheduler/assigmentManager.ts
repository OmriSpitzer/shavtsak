import { RANKS, scheduledDays, type Rank } from '../../shared/systemTypes.tsx';
import { Assignments } from '../db/assignments.ts';
import { memberCounts, Missions } from '../db/missions.ts';
import { MilitaryRanks } from '../db/militaryRanks.ts';
import { Users } from '../db/users.ts';
import { rankLevels } from '../globals.ts';
import { Eligibility } from './eligibility.ts';
import { Member } from './member.ts';
import { Opening } from './opening.ts';
import type { EditContext, SchedulerRank, StoredAssignment, StoredJob, StoredUser } from './types.ts';

// Assignment edit error class
export class AssignmentEditError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Assignment manager class
export class AssignmentManager {
  // Insert an assignment
  static async insert(input: { jobId: string, day: string, memberId: string }): Promise<void> {
    const context = await AssignmentManager.loadContext();
    const job = context.jobs.find((item) => String(item._id) === input.jobId);
    if (!job) throw new AssignmentEditError(404, 'mission_missing', 'המשימה לא נמצאה');
    if (!scheduledDays(job).includes(input.day)) throw new AssignmentEditError(400, 'mission_day', 'המשימה לא רצה ביום זה');
    const user = context.users.find((item) => item.name === input.memberId);
    if (!user) throw new AssignmentEditError(404, 'user_missing', 'המשתמש לא נמצא');
    const member = AssignmentManager.toMember(user, context.rankIds);
    if (!member) throw new AssignmentEditError(400, 'not_eligible', 'המשתמש לא עומד בתנאי השיבוץ');
    const taken = AssignmentManager.seated(context, input.jobId, input.day, null);
    if (taken.some((item) => item.memberId === member.name)) {
      throw new AssignmentEditError(409, 'already_assigned', 'המשתמש כבר משובץ למשימה זו');
    }
    if (taken.length >= AssignmentManager.seats(job)) {
      throw new AssignmentEditError(409, 'mission_full', 'אין מקום פנוי במשימה');
    }
    AssignmentManager.creditOthers(member, context, null);
    const opening = AssignmentManager.openingFor(job, input.day, 0);
    AssignmentManager.assertEligible(member, opening, context);
    const range = opening.range();
    await Assignments.create({
      memberId: member.name,
      jobId: input.jobId,
      day: input.day,
      done: range !== null && Date.now() >= range.end,
      timestamp: AssignmentManager.dayStamp(input.day),
    });
  }

  // Change an assignment
  static async change(id: string, memberId: string): Promise<void> {
    const context = await AssignmentManager.loadContext();
    const current = context.assignments.find((item) => String(item._id) === id);
    if (!current) throw new AssignmentEditError(404, 'assignment_missing', 'השיבוץ לא נמצא');
    const job = context.jobs.find((item) => String(item._id) === current.jobId);
    if (!job) throw new AssignmentEditError(404, 'mission_missing', 'המשימה לא נמצאה');
    const day = AssignmentManager.assignmentDay(current);
    if (!day || !scheduledDays(job).includes(day)) throw new AssignmentEditError(400, 'mission_day', 'המשימה לא רצה ביום זה');
    const user = context.users.find((item) => item.name === memberId);
    if (!user) throw new AssignmentEditError(404, 'user_missing', 'המשתמש לא נמצא');
    const member = AssignmentManager.toMember(user, context.rankIds);
    if (!member) throw new AssignmentEditError(400, 'not_eligible', 'המשתמש לא עומד בתנאי השיבוץ');
    const taken = AssignmentManager.seated(context, current.jobId, day, id);
    if (taken.some((item) => item.memberId === member.name)) {
      throw new AssignmentEditError(409, 'already_assigned', 'המשתמש כבר משובץ למשימה זו');
    }
    AssignmentManager.creditOthers(member, context, id);
    const opening = AssignmentManager.openingFor(job, day, 0);
    AssignmentManager.assertEligible(member, opening, context);
    const range = opening.range();
    await Assignments.updateOne({ _id: current._id }, {
      $set: {
        memberId: member.name,
        day,
        done: range !== null && Date.now() >= range.end,
        timestamp: AssignmentManager.dayStamp(day),
      },
    });
  }

  // Store a clock on one assignment. Hours that match the mission are cleared.
  static async retime(id: string, startHour: string, endHour: string): Promise<void> {
    if (!AssignmentManager.isClock(startHour) || !AssignmentManager.isClock(endHour)) {
      throw new AssignmentEditError(400, 'bad_hours', 'השעות אינן תקינות');
    }
    const context = await AssignmentManager.loadContext();
    const current = context.assignments.find((item) => String(item._id) === id);
    if (!current) throw new AssignmentEditError(404, 'assignment_missing', 'השיבוץ לא נמצא');
    const job = context.jobs.find((item) => String(item._id) === current.jobId);
    if (!job) throw new AssignmentEditError(404, 'mission_missing', 'המשימה לא נמצאה');
    const day = AssignmentManager.assignmentDay(current);
    if (!day || !scheduledDays(job).includes(day)) throw new AssignmentEditError(400, 'mission_day', 'המשימה לא רצה ביום זה');
    const user = context.users.find((item) => item.name === current.memberId);
    if (!user) throw new AssignmentEditError(404, 'user_missing', 'המשתמש לא נמצא');
    const member = AssignmentManager.toMember(user, context.rankIds);
    if (!member) throw new AssignmentEditError(400, 'not_eligible', 'המשתמש לא עומד בתנאי השיבוץ');
    AssignmentManager.creditOthers(member, context, id);
    const same = startHour === job.startHour && endHour === job.endHour;
    const opening = AssignmentManager.openingFor(job, day, 0, same ? undefined : { startHour, endHour });
    AssignmentManager.assertEligible(member, opening, context);
    const range = opening.range();
    const done = range !== null && Date.now() >= range.end;
    if (same) {
      await Assignments.updateOne({ _id: current._id }, { $unset: { startHour: '', endHour: '' }, $set: { done } });
      return;
    }
    await Assignments.updateOne({ _id: current._id }, { $set: { startHour, endHour, done } });
  }

  // Names that add or change would reject for this seat
  static async blockedNames(input: { jobId: string, day: string, assignmentId: string | null, roster?: boolean }): Promise<string[]> {
    const context = await AssignmentManager.loadContext();
    let jobId = input.jobId;
    let day = input.day;
    const assignmentId = input.assignmentId;
    const roster = Boolean(input.roster) && !assignmentId;
    if (assignmentId) {
      const current = context.assignments.find((item) => String(item._id) === assignmentId);
      if (!current) throw new AssignmentEditError(404, 'assignment_missing', 'השיבוץ לא נמצא');
      jobId = current.jobId;
      day = AssignmentManager.assignmentDay(current);
    }
    const job = context.jobs.find((item) => String(item._id) === jobId);
    if (!job) throw new AssignmentEditError(404, 'mission_missing', 'המשימה לא נמצאה');
    if (!day || !scheduledDays(job).includes(day)) throw new AssignmentEditError(400, 'mission_day', 'המשימה לא רצה ביום זה');
    const taken = roster ? [] : AssignmentManager.seated(context, jobId, day, assignmentId);
    const full = !roster && !assignmentId && taken.length >= AssignmentManager.seats(job);
    const blocked: string[] = [];
    for (const user of context.users) {
      if (full || taken.some((item) => item.memberId === user.name)) {
        blocked.push(user.name);
        continue;
      }
      const member = AssignmentManager.toMember(user, context.rankIds);
      if (!member) {
        blocked.push(user.name);
        continue;
      }
      AssignmentManager.creditOthers(member, context, assignmentId, roster ? { jobId, day } : undefined);
      const opening = AssignmentManager.openingFor(job, day, 0);
      try {
        AssignmentManager.assertEligible(member, opening, context);
      } catch {
        blocked.push(user.name);
      }
    }
    return blocked;
  }

  // Remove an assignment
  static async remove(id: string): Promise<void> {
    const removed = await Assignments.findByIdAndDelete(id);
    if (!removed) throw new AssignmentEditError(404, 'assignment_missing', 'השיבוץ לא נמצא');
  }

  // Load the context
  private static async loadContext(): Promise<EditContext> {
    const [users, jobs, ranks, assignments] = await Promise.all([
      Users.find().lean<StoredUser[]>(),
      Missions.find().lean<StoredJob[]>(),
      MilitaryRanks.find().lean<{ name: string, rank_id: number }[]>(),
      Assignments.find().lean<StoredAssignment[]>(),
    ]);
    const catalog: SchedulerRank[] = ranks.map((rank) => ({ name: rank.name, rankId: rank.rank_id }));
    return {
      jobs,
      users,
      assignments,
      rankIds: rankLevels(catalog),
    };
  }

  // Convert a stored user to a member
  private static toMember(user: StoredUser, rankIds: ReadonlyMap<string, number>): Member | null {
    if (!AssignmentManager.isRank(user.rank)) return null;
    const rankId = rankIds.get(user.rank);
    if (rankId === undefined) return null;
    return new Member({
      name: user.name,
      rank: user.rank,
      qualifications: user.qualifications ?? [],
      statusTimestamp: user.status_timestamp ?? null,
      status: user.status ?? 'home',
      statusHours: user.status_hours ?? 0,
      statusTomorrow: user.status_tomorrow ?? 'home',
      statusTomorrowHours: user.status_tomorrow_hours ?? 0,
      statusDayAfterTomorrow: user.status_day_after_tomorrow ?? 'home',
      statusDayAfterTomorrowHours: user.status_day_after_tomorrow_hours ?? 0,
    }, rankId);
  }

  // Convert a stored job to an opening. Hours override the mission clock for one assignment.
  private static openingFor(job: StoredJob, day: string, slot: number, hours?: { startHour: string, endHour: string }): Opening {
    return new Opening(
      String(job._id),
      job.name,
      day,
      slot,
      hours?.startHour ?? job.startHour,
      hours?.endHour ?? job.endHour,
      job.minRank,
      job.maxRank,
      job.qualifications ?? [],
      job.requireBreak !== false,
      job.jobId ?? String(job._id),
      job.preferLastPatrol === true,
    );
  }

  // Hours stored on an assignment, when both are set
  private static storedHours(assignment: StoredAssignment): { startHour: string, endHour: string } | undefined {
    if (!assignment.startHour || !assignment.endHour) return undefined;
    return { startHour: assignment.startHour, endHour: assignment.endHour };
  }

  // Quarter-hour clock, the same shape missions store
  private static isClock(value: string): boolean {
    return /^([01]\d|2[0-3]):(00|15|30|45)$/.test(value);
  }

  // Credit other assignments
  private static creditOthers(member: Member, context: EditContext, skipId: string | null, skipMission?: { jobId: string, day: string }): void {
    for (const assignment of context.assignments) {
      if (assignment.memberId !== member.name || String(assignment._id) === skipId) continue;
      if (skipMission && assignment.jobId === skipMission.jobId && AssignmentManager.assignmentDay(assignment) === skipMission.day) continue;
      const job = context.jobs.find((item) => String(item._id) === assignment.jobId);
      if (!job) continue;
      const day = AssignmentManager.assignmentDay(assignment);
      if (!day) continue;
      const opening = AssignmentManager.openingFor(job, day, 0, AssignmentManager.storedHours(assignment));
      member.credit(job.jobId ?? String(job._id), opening.range(), opening.requireBreak);
    }
  }

  // Assert eligibility
  private static assertEligible(member: Member, opening: Opening, context: EditContext): void {
    const range = opening.range();
    if (range && member.occupies(range)) {
      throw new AssignmentEditError(409, 'overlap', 'המשתמש משובץ למשימה חופפת');
    }
    const eligibility = new Eligibility(context.rankIds);
    const dayStatus = member.dutyStatus(opening.day);
    if (!eligibility.isAllowed(member, opening, true) || dayStatus !== 'miluim') {
      throw new AssignmentEditError(400, 'not_eligible', 'המשתמש לא עומד בתנאי השיבוץ');
    }
  }

  // Assignments already stored for one mission on one day
  private static seated(context: EditContext, jobId: string, day: string, skipId: string | null): StoredAssignment[] {
    return context.assignments.filter((item) => {
      return item.jobId === jobId && AssignmentManager.assignmentDay(item) === day && String(item._id) !== skipId;
    });
  }

  // Headcount stored on the mission
  private static seats(job: StoredJob): number {
    return memberCounts(job)?.maxMembers ?? 0;
  }

  // Day stored on an assignment, or the day of its timestamp
  private static assignmentDay(assignment: StoredAssignment): string {
    if (assignment.day && AssignmentManager.realDay(assignment.day)) return assignment.day;
    if (!assignment.timestamp) return '';
    const date = assignment.timestamp instanceof Date ? assignment.timestamp : new Date(assignment.timestamp);
    if (Number.isNaN(date.getTime())) return '';
    return AssignmentManager.dateKey(date);
  }

  // Noon on the assignment day, so a missing day can be read back from the timestamp
  private static dayStamp(day: string): Date {
    const [year, month, date] = day.split('-').map(Number);
    return new Date(year, month - 1, date, 12, 0, 0, 0);
  }

  // Convert a date to a key
  private static dateKey(value: Date): string {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private static realDay(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  // Check if a value is a rank
  private static isRank(value: string | null): value is Rank {
    return !!value && (RANKS as readonly string[]).includes(value);
  }
}
