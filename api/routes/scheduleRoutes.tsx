import { Router, type Request, type Response } from 'express';
import { Assignments, type AssignmentDocument } from '../db/assignments.ts';
import { Jobs } from '../db/jobs.ts';
import { MilitaryRanks } from '../db/militaryRanks.ts';
import { Missions, type MissionDocument } from '../db/missions.ts';
import { Users, type UserDocument } from '../db/users.ts';
import { sendError } from '../globals.ts';
import { AssignmentEditError, AssignmentManager } from '../scheduler/assigmentManager.ts';
import { Opening } from '../scheduler/opening.ts';
import { Scheduler } from '../scheduler/scheduler.ts';
import type { PresenceStatus, SchedulerAssignment, SchedulerJob, SchedulerUser } from '../scheduler/types.ts';
import { scheduledDays, type ScheduleData, type ScheduleSlot } from '../../shared/systemTypes.tsx';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

class ScheduleError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function dayKey(value: Date): string {
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}

function shiftDay(day: string, amount: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const next = new Date(year, month - 1, date + amount);
  return dayKey(next);
}

function parseDay(value: unknown): string | null {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return null;
  const [year, month, date] = value.split('-').map(Number);
  const parsed = new Date(year, month - 1, date);
  if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== date) return null;
  return value;
}

function dayStart(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}

function storedDay(assignment: { day?: string, timestamp: Date }): string {
  if (assignment.day && parseDay(assignment.day)) return assignment.day;
  const timestamp = assignment.timestamp instanceof Date ? assignment.timestamp : new Date(assignment.timestamp);
  return dayKey(timestamp);
}

function routeId(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function isDuplicate(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === 11000;
}

function fail(res: Response, error: unknown, fallback: string): void {
  if (error instanceof ScheduleError || error instanceof AssignmentEditError) {
    sendError(res, error.status, error.code, error.message);
    return;
  }
  console.error(error);
  sendError(res, 500, 'schedule_failed', fallback);
}

// Tomorrow and the two days after it. Today and every earlier day stay.
function upcomingDays(now = new Date()): string[] {
  const today = dayKey(now);
  return [1, 2, 3].map((offset) => shiftDay(today, offset));
}

async function readSchedule(): Promise<ScheduleData> {
  const [users, missions, assignments] = await Promise.all([
    Users.find().lean(),
    Missions.find().lean(),
    Assignments.find().lean(),
  ]);
  const known = new Set(users.map((user) => user.name));
  const missionById = new Map(missions.map((mission) => [String(mission._id), mission]));
  const slots: ScheduleSlot[] = assignments.map((assignment) => {
    const mission = missionById.get(assignment.jobId);
    return {
      id: String(assignment._id),
      jobName: mission?.name ?? '',
      day: storedDay(assignment),
      startHour: mission?.startHour ?? '',
      endHour: mission?.endHour ?? '',
      jobId: assignment.jobId,
      memberId: assignment.memberId,
      memberName: known.has(assignment.memberId) ? assignment.memberId : null,
      done: assignment.done,
    };
  });
  slots.sort((left, right) => left.day.localeCompare(right.day) || left.startHour.localeCompare(right.startHour) || left.jobName.localeCompare(right.jobName, 'he'));
  return {
    slots,
    openings: [],
    impact: { jobCount: slots.length, mean: 0, weight: 0, gap: 0 },
  };
}

function travelStatus(value: string): PresenceStatus {
  if (value === 'miluim' || value === 'go' || value === 'return') return value;
  return 'home';
}

function clockHour(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value > 23) return 0;
  return value;
}

function dayStamp(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12, 0, 0, 0);
}

function shiftEnded(day: string, startHour: string, endHour: string): boolean {
  const range = new Opening('', '', day, 0, startHour, endHour, '', '', [], false, '').range();
  return range !== null && Date.now() >= range.end;
}

function toSchedulerUser(user: UserDocument): SchedulerUser {
  return {
    name: user.name,
    rank: user.rank,
    qualifications: user.qualifications ?? [],
    statusTimestamp: user.status_timestamp,
    status: user.status === 'miluim' ? 'miluim' : 'home',
    statusTomorrow: travelStatus(user.status_tomorrow),
    statusTomorrowHours: clockHour(user.status_tomorrow_hours),
    statusDayAfterTomorrow: travelStatus(user.status_day_after_tomorrow),
    statusDayAfterTomorrowHours: clockHour(user.status_day_after_tomorrow_hours),
  };
}

function toSchedulerJob(mission: MissionDocument & { _id: unknown }): SchedulerJob {
  return {
    id: String(mission._id),
    name: mission.name,
    fairnessJobId: mission.jobId,
    days: scheduledDays(mission),
    requiredMembers: mission.requiredMembers,
    startHour: mission.startHour,
    endHour: mission.endHour,
    minRank: mission.minRank,
    maxRank: mission.maxRank,
    qualifications: mission.qualifications ?? [],
    requireBreak: mission.requireBreak !== false,
  };
}

function existingSeats(assignments: (AssignmentDocument & { _id: unknown })[]): SchedulerAssignment[] {
  const groups = new Map<string, { jobId: string, day: string, rows: (AssignmentDocument & { _id: unknown })[] }>();
  for (const assignment of assignments) {
    const day = storedDay(assignment);
    const key = `${assignment.jobId}\0${day}`;
    const group = groups.get(key) ?? { jobId: assignment.jobId, day, rows: [] };
    group.rows.push(assignment);
    groups.set(key, group);
  }
  const seats: SchedulerAssignment[] = [];
  for (const group of groups.values()) {
    const rows = [...group.rows].sort((left, right) => String(left._id).localeCompare(String(right._id)));
    rows.forEach((assignment, slot) => {
      seats.push({
        memberId: assignment.memberId,
        jobId: group.jobId,
        day: group.day,
        slot,
        done: assignment.done,
      });
    });
  }
  return seats;
}

async function createSchedule(): Promise<{ assignmentCount: number, day: string | null }> {
  const [users, missions, ranks, assignments] = await Promise.all([
    Users.find().lean(),
    Missions.find().lean(),
    MilitaryRanks.find().lean(),
    Assignments.find().lean(),
  ]);
  const jobs = missions.map((mission) => toSchedulerJob(mission));
  const created = Scheduler.create({
    users: users.map((user) => toSchedulerUser(user)),
    jobs,
    ranks: ranks.map((rank) => ({ name: rank.name, rankId: rank.rank_id })),
    doneAssignments: existingSeats(assignments),
  });
  if (created.length === 0) return { assignmentCount: 0, day: null };
  const missionById = new Map(jobs.map((job) => [job.id, job]));
  await Assignments.insertMany(created.map((assignment) => {
    const mission = missionById.get(assignment.jobId);
    return {
      memberId: assignment.memberId,
      jobId: assignment.jobId,
      day: assignment.day,
      done: mission ? shiftEnded(assignment.day, mission.startHour, mission.endHour) : false,
      timestamp: dayStamp(assignment.day),
    };
  }));
  const day = created.map((assignment) => assignment.day).sort()[0] ?? null;
  return { assignmentCount: created.length, day };
}

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  try {
    res.json(await readSchedule());
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'schedule_failed', 'טעינת השיבוץ נכשלה');
  }
});

router.post('/', async (_req: Request, res: Response) => {
  try {
    res.json(await createSchedule());
  } catch (error) {
    if (isDuplicate(error)) {
      sendError(res, 409, 'already_assigned', 'המשתמש כבר משובץ למשימה זו');
      return;
    }
    fail(res, error, 'יצירת השיבוץ נכשלה');
  }
});

router.delete('/', async (_req: Request, res: Response) => {
  try {
    const days = upcomingDays();
    const from = dayStart(days[0]);
    const until = dayStart(shiftDay(days[days.length - 1], 1));
    await Assignments.deleteMany({
      $or: [
        { day: { $in: days } },
        {
          timestamp: { $gte: from, $lt: until },
          $or: [{ day: { $exists: false } }, { day: null }, { day: '' }],
        },
      ],
    });
    res.json(await readSchedule());
  } catch (error) {
    fail(res, error, 'מחיקת השיבוץ נכשלה');
  }
});

router.get('/fairness', async (_req: Request, res: Response) => {
  try {
    const [users, jobs, missions, assignments] = await Promise.all([
      Users.find().lean(),
      Jobs.find().lean(),
      Missions.find().lean(),
      Assignments.find().lean(),
    ]);

    const columns = jobs
      .map((job) => ({ id: String(job._id), name: job.name }))
      .sort((left, right) => left.name.localeCompare(right.name, 'he') || left.id.localeCompare(right.id));
    const jobIndex = new Map(columns.map((job, index) => [job.id, index]));
    const missionJob = new Map(missions.map((mission) => [String(mission._id), mission.jobId]));

    const rows = users
      .map((user) => ({
        name: user.name,
        counts: columns.map(() => 0),
      }))
      .sort((left, right) => left.name.localeCompare(right.name, 'he'));
    const userIndex = new Map(rows.map((row, index) => [row.name, index]));

    for (const assignment of assignments) {
      const jobId = missionJob.get(assignment.jobId);
      const rowAt = userIndex.get(assignment.memberId);
      const columnAt = jobId === undefined ? undefined : jobIndex.get(jobId);
      if (rowAt === undefined || columnAt === undefined) continue;
      rows[rowAt].counts[columnAt] += 1;
    }

    res.json({ jobs: columns, rows });
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'fairness_failed', 'טעינת טבלת הצדק נכשלה');
  }
});

router.post('/assignment/:id', async (req: Request, res: Response) => {
  try {
    const missionId = routeId(req.params.id);
    const day = parseDay(req.body?.day);
    const memberId = typeof req.body?.memberId === 'string' ? req.body.memberId.trim() : '';
    if (!OBJECT_ID.test(missionId)) throw new ScheduleError(404, 'mission_missing', 'המשימה לא נמצאה');
    if (!day) throw new ScheduleError(400, 'bad_day', 'היום אינו תקין');
    if (!memberId) throw new ScheduleError(400, 'user_missing', 'המשתמש לא נמצא');
    await AssignmentManager.insert({ jobId: missionId, day, memberId });
    res.status(201).json(await readSchedule());
  } catch (error) {
    if (isDuplicate(error)) {
      sendError(res, 409, 'already_assigned', 'המשתמש כבר משובץ למשימה זו');
      return;
    }
    fail(res, error, 'הוספת השיבוץ נכשלה');
  }
});

router.patch('/assignment/:id', async (req: Request, res: Response) => {
  try {
    const id = routeId(req.params.id);
    const memberId = typeof req.body?.memberId === 'string' ? req.body.memberId.trim() : '';
    if (!OBJECT_ID.test(id)) throw new ScheduleError(404, 'assignment_missing', 'השיבוץ לא נמצא');
    if (!memberId) throw new ScheduleError(400, 'user_missing', 'המשתמש לא נמצא');
    await AssignmentManager.change(id, memberId);
    res.json(await readSchedule());
  } catch (error) {
    if (isDuplicate(error)) {
      sendError(res, 409, 'already_assigned', 'המשתמש כבר משובץ למשימה זו');
      return;
    }
    fail(res, error, 'שינוי השיבוץ נכשל');
  }
});

router.delete('/assignment/:id', async (req: Request, res: Response) => {
  try {
    const id = routeId(req.params.id);
    if (!OBJECT_ID.test(id)) throw new ScheduleError(404, 'assignment_missing', 'השיבוץ לא נמצא');
    await AssignmentManager.remove(id);
    res.json(await readSchedule());
  } catch (error) {
    fail(res, error, 'מחיקת השיבוץ נכשלה');
  }
});

export default router;
