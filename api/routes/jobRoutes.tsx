import mongoose from 'mongoose';
import { Router, type Request, type Response } from 'express';
import { RANKS, WEEKDAYS, jobCalendar, type JobRecord, type Rank, type UserType, type Weekday } from '../../shared/systemTypes.tsx';
import { ActionLog } from '../db/actionLog.ts';
import { Assignment } from '../db/assignments.ts';
import { Job } from '../db/jobs.ts';
import { loadPublishedSchedule } from '../db/publishedSchedule.ts';
import { Qualification } from '../db/qualifications.ts';
import { User } from '../db/users.ts';
import { sendError } from '../globals.ts';
import { cachePublishedSchedule, clearPublishedSchedule } from '../redis/schedule.ts';
import { acceptsAuthentication, getSession } from '../redis/session.ts';

const QUARTER_MINUTES = new Set([0, 15, 30, 45]);

function isUserType(value: number): value is UserType {
  return value === 1 || value === 2 || value === 3;
}

function isRank(value: unknown): value is Rank {
  return typeof value === 'string' && (RANKS as readonly string[]).includes(value);
}

function isWeekday(value: unknown): value is Weekday {
  return typeof value === 'number' && (WEEKDAYS as readonly number[]).includes(value);
}

function routeId(value: string | string[] | undefined): string {
  const id = Array.isArray(value) ? value[0] : value;
  return typeof id === 'string' ? id.trim() : '';
}

function headerValue(req: Request, name: string): string {
  const value = req.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

function isClock(value: unknown): value is string {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(value)) return false;
  return QUARTER_MINUTES.has(Number(value.slice(3)));
}

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

type StoredJob = {
  _id: unknown
  name: string
  startDate?: string
  endDate?: string
  weekdays?: number[]
  days?: string[]
  requiredMembers: number
  startHour: string
  endHour: string
  minRank: string
  maxRank: string
  qualifications?: string[]
};

function asRecord(job: StoredJob): JobRecord | null {
  if (!isRank(job.minRank) || !isRank(job.maxRank)) return null;
  const calendar = jobCalendar(job);
  if (!calendar) return null;
  return {
    id: String(job._id),
    name: job.name,
    startDate: calendar.startDate,
    endDate: calendar.endDate,
    weekdays: calendar.weekdays,
    requiredMembers: job.requiredMembers,
    startHour: job.startHour,
    endHour: job.endHour,
    minRank: job.minRank,
    maxRank: job.maxRank,
    qualifications: job.qualifications ?? [],
  };
}

async function requireManager(req: Request, res: Response) {
  const uId = headerValue(req, 'x-user-id');
  const authenticationId = headerValue(req, 'x-authentication-id');
  if (!uId || !authenticationId) {
    sendError(res, 401, 'missing_authentication', 'נדרשת כניסה מחדש');
    return null;
  }
  const session = await getSession(uId);
  if (!session || !acceptsAuthentication(session, authenticationId)) {
    sendError(res, 401, 'invalid_authentication', 'נדרשת כניסה מחדש');
    return null;
  }
  const stored = await User.findOne({ u_id: session.uId }).lean<{ type: number } | null>();
  if (!stored || !isUserType(stored.type) || stored.type === 1) {
    sendError(res, 403, 'forbidden', 'אין הרשאה לנהל משימות');
    return null;
  }
  return authenticationId;
}

async function parseJob(body: unknown): Promise<Omit<JobRecord, 'id'> | null> {
  if (!body || typeof body !== 'object') return null;
  const data = body as Omit<JobRecord, 'id'>;
  if (typeof data.name !== 'string' || data.name.trim() === '') return null;
  if (!isDate(data.startDate) || !isDate(data.endDate) || data.endDate < data.startDate) return null;
  if (!Array.isArray(data.weekdays) || data.weekdays.length === 0 || data.weekdays.some((day) => !isWeekday(day))) return null;
  const weekdays = WEEKDAYS.filter((day) => data.weekdays.includes(day));
  if (weekdays.length !== new Set(data.weekdays).size) return null;
  if (!Number.isInteger(data.requiredMembers) || data.requiredMembers < 1) return null;
  if (!isClock(data.startHour) || !isClock(data.endHour)) return null;
  if (!isRank(data.minRank) || !isRank(data.maxRank)) return null;
  if (RANKS.indexOf(data.minRank) > RANKS.indexOf(data.maxRank)) return null;
  if (!Array.isArray(data.qualifications) || data.qualifications.some((item) => typeof item !== 'string')) return null;
  const qualifications = [...new Set(data.qualifications.map((item) => item.trim()).filter((item) => item !== ''))];
  if (qualifications.length > 0) {
    const known = await Qualification.find({ name: { $in: qualifications } }).distinct('name');
    if (known.length !== qualifications.length) return null;
  }
  return {
    name: data.name.trim(),
    startDate: data.startDate,
    endDate: data.endDate,
    weekdays,
    requiredMembers: data.requiredMembers,
    startHour: data.startHour,
    endHour: data.endHour,
    minRank: data.minRank,
    maxRank: data.maxRank,
    qualifications,
  };
}

const router = Router();

router.get('/qualifications', async (req, res) => {
  const actor = await requireManager(req, res);
  if (!actor) return;
  const rows = await Qualification.find().lean<{ _id: unknown, name: string, english: string }[]>();
  rows.sort((left, right) => left.name.localeCompare(right.name, 'he'));
  res.json(rows.map((row) => ({
    id: String(row._id),
    name: row.name,
    english: row.english,
  })));
});

router.get('/', async (req, res) => {
  const actor = await requireManager(req, res);
  if (!actor) return;
  const jobs = await Job.find().lean<StoredJob[]>();
  const records = jobs.flatMap((job) => {
    const record = asRecord(job);
    return record ? [record] : [];
  });
  records.sort((left, right) => left.name.localeCompare(right.name, 'he'));
  res.json(records);
});

router.post('/', async (req, res) => {
  const authenticationId = await requireManager(req, res);
  if (!authenticationId) return;
  const job = await parseJob(req.body);
  if (!job) {
    sendError(res, 400, 'invalid_job', 'המשימה אינה תקינה');
    return;
  }
  const created = await Job.create(job);
  await ActionLog.create({
    at: new Date(),
    authenticationId,
    kind: 'jobs',
    applied: true,
    detail: { id: String(created._id), name: job.name },
  });
  const record = asRecord({ ...job, _id: created._id });
  res.status(201).json(record);
});

async function refreshPublishedSchedule(): Promise<void> {
  try {
    await cachePublishedSchedule(await loadPublishedSchedule());
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    await clearPublishedSchedule().catch(() => undefined);
  }
}

// Seeded jobs keep a string _id. Jobs created here use an ObjectId.
function jobFilter(id: string) {
  if (!mongoose.isValidObjectId(id)) return { _id: id };
  return { $or: [{ _id: id }, { _id: new mongoose.Types.ObjectId(id) }] };
}

function storedJob(result: unknown): StoredJob | null {
  if (!result || typeof result !== 'object') return null;
  if ('_id' in result) return result as StoredJob;
  if ('value' in result && result.value && typeof result.value === 'object') return result.value as StoredJob;
  return null;
}

router.put('/:id', async (req, res) => {
  const authenticationId = await requireManager(req, res);
  if (!authenticationId) return;
  const id = routeId(req.params.id);
  if (id === '') {
    sendError(res, 404, 'unknown_job', 'המשימה לא נמצאה');
    return;
  }
  const job = await parseJob(req.body);
  if (!job) {
    sendError(res, 400, 'invalid_job', 'המשימה אינה תקינה');
    return;
  }
  const updated = storedJob(await Job.collection.findOneAndUpdate(
    jobFilter(id),
    { $set: job },
    { returnDocument: 'after' },
  ));
  if (!updated) {
    sendError(res, 404, 'unknown_job', 'המשימה לא נמצאה');
    return;
  }
  await ActionLog.create({
    at: new Date(),
    authenticationId,
    kind: 'jobs',
    applied: true,
    detail: { action: 'update', id, name: job.name },
  });
  await refreshPublishedSchedule();
  res.json(asRecord({ ...job, _id: updated._id }));
});

router.delete('/:id', async (req, res) => {
  const authenticationId = await requireManager(req, res);
  if (!authenticationId) return;
  const id = routeId(req.params.id);
  if (id === '') {
    sendError(res, 404, 'unknown_job', 'המשימה לא נמצאה');
    return;
  }
  const removed = storedJob(await Job.collection.findOneAndDelete(jobFilter(id)));
  if (!removed) {
    sendError(res, 404, 'unknown_job', 'המשימה לא נמצאה');
    return;
  }
  await Assignment.deleteMany({ jobId: id });
  await ActionLog.create({
    at: new Date(),
    authenticationId,
    kind: 'jobs',
    applied: true,
    detail: { action: 'delete', id, name: removed.name },
  });
  await refreshPublishedSchedule();
  res.status(204).send();
});

export default router;
