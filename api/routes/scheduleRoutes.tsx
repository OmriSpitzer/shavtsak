import { Router, type Request, type Response } from 'express';
import { Assignments } from '../db/assignments.ts';
import { Jobs } from '../db/jobs.ts';
import { Missions } from '../db/missions.ts';
import { Users } from '../db/users.ts';
import { sendError } from '../globals.ts';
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

function dayStamp(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12, 0, 0, 0);
}

function clock(hour: string): { h: number, m: number } {
  const [h, m] = hour.split(':').map(Number);
  return { h: Number.isFinite(h) ? h : 0, m: Number.isFinite(m) ? m : 0 };
}

function span(day: string, startHour: string, endHour: string): { start: number, end: number } {
  const [year, month, date] = day.split('-').map(Number);
  const startClock = clock(startHour);
  const endClock = clock(endHour);
  const start = new Date(year, month - 1, date, startClock.h, startClock.m, 0, 0).getTime();
  const end = new Date(year, month - 1, date, endClock.h, endClock.m, 0, 0).getTime();
  return { start, end: end <= start ? end + 86_400_000 : end };
}

function shiftEnded(day: string, startHour: string, endHour: string, now = new Date()): boolean {
  return now.getTime() >= span(day, startHour, endHour).end;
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
  if (error instanceof ScheduleError) {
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
  const names = new Map(users.map((user) => [user.u_id, user.name]));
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
      memberName: names.get(assignment.memberId) ?? null,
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

async function assertSeat(
  mission: { _id: unknown, startHour: string, endHour: string, requiredMembers: number, startDate?: string, endDate?: string, weekdays?: number[], days?: string[] },
  day: string,
  memberId: string,
  skipId?: string,
): Promise<void> {
  const user = await Users.findOne({ u_id: memberId }).lean();
  if (!user) throw new ScheduleError(404, 'user_missing', 'המשתמש לא נמצא');
  if (!scheduledDays(mission).includes(day)) throw new ScheduleError(400, 'mission_day', 'המשימה לא רצה ביום זה');

  const missionId = String(mission._id);
  const [onMission, mine, missions] = await Promise.all([
    Assignments.find({ jobId: missionId }).lean(),
    Assignments.find({ memberId }).lean(),
    Missions.find().lean(),
  ]);
  const missionById = new Map(missions.map((item) => [String(item._id), item]));
  const seated = onMission.filter((item) => String(item._id) !== skipId && storedDay(item) === day);
  if (seated.some((item) => item.memberId === memberId)) {
    throw new ScheduleError(409, 'already_assigned', 'המשתמש כבר משובץ למשימה זו');
  }
  if (!skipId && seated.length >= mission.requiredMembers) {
    throw new ScheduleError(409, 'mission_full', 'אין מקום פנוי במשימה');
  }

  const next = span(day, mission.startHour, mission.endHour);
  for (const item of mine) {
    if (String(item._id) === skipId) continue;
    const other = missionById.get(item.jobId);
    if (!other) continue;
    const taken = span(storedDay(item), other.startHour, other.endHour);
    if (next.start < taken.end && taken.start < next.end) {
      throw new ScheduleError(409, 'overlap', 'המשתמש משובץ למשימה חופפת');
    }
  }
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
  // TODO: Create a new schedule
  sendError(res, 501, 'not_implemented', 'יצירת השיבוץ עדיין לא זמינה');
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
        uId: user.u_id,
        name: user.name,
        counts: columns.map(() => 0),
      }))
      .sort((left, right) => left.name.localeCompare(right.name, 'he') || left.uId.localeCompare(right.uId));
    const userIndex = new Map(rows.map((row, index) => [row.uId, index]));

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
    const mission = await Missions.findById(missionId).lean();
    if (!mission) throw new ScheduleError(404, 'mission_missing', 'המשימה לא נמצאה');
    await assertSeat(mission, day, memberId);
    await Assignments.create({
      memberId,
      jobId: String(mission._id),
      day,
      done: shiftEnded(day, mission.startHour, mission.endHour),
      timestamp: dayStamp(day),
    });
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
    const current = await Assignments.findById(id);
    if (!current) throw new ScheduleError(404, 'assignment_missing', 'השיבוץ לא נמצא');
    const mission = await Missions.findById(current.jobId).lean();
    if (!mission) throw new ScheduleError(404, 'mission_missing', 'המשימה לא נמצאה');
    const day = storedDay(current);
    await assertSeat(mission, day, memberId, String(current._id));
    current.memberId = memberId;
    current.day = day;
    current.done = shiftEnded(day, mission.startHour, mission.endHour);
    current.timestamp = dayStamp(day);
    await current.save();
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
    const removed = await Assignments.findByIdAndDelete(id);
    if (!removed) throw new ScheduleError(404, 'assignment_missing', 'השיבוץ לא נמצא');
    res.json(await readSchedule());
  } catch (error) {
    fail(res, error, 'מחיקת השיבוץ נכשלה');
  }
});

export default router;
