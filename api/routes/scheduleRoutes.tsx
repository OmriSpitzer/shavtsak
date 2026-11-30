import { Router, type Request, type Response } from 'express';
import type { ScheduleData, UserType } from '../../shared/systemTypes.tsx';
import { ActionLog } from '../db/actionLog.ts';
import { Assignment } from '../db/assignments.ts';
import { applyAssignmentDone, loadPublishedSchedule, scheduleOpenings, syncAssignmentDone } from '../db/publishedSchedule.ts';
import { User } from '../db/users.ts';
import { sendError } from '../globals.ts';
import { cachePublishedSchedule, clearPublishedSchedule, readCachedSchedule, withScheduleLock } from '../redis/schedule.ts';
import { acceptsAuthentication, getSession } from '../redis/session.ts';
import { createSchedule } from '../scheduler/createSchedule.ts';
import { AssignmentEditError, changeAssignment, insertAssignment, removeAssignment } from '../scheduler/editAssignment.ts';

function isUserType(value: number): value is UserType {
  return value === 1 || value === 2 || value === 3;
}

function headerValue(req: Request, name: string): string {
  const value = req.get(name);
  return typeof value === 'string' ? value.trim() : '';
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
    sendError(res, 403, 'forbidden', 'אין הרשאה לנהל שיבוצים');
    return null;
  }
  return authenticationId;
}

const router = Router();

async function publishedSchedule(): Promise<ScheduleData> {
  const schedule = await loadPublishedSchedule();
  await cachePublishedSchedule(schedule);
  schedule.openings = await scheduleOpenings(schedule.slots);
  return schedule;
}

router.get('/', async (_req, res) => {
  const cached = await readCachedSchedule();
  const usable = !!cached && cached.slots.every((slot) => typeof slot.id === 'string' && slot.id !== '');
  const schedule = usable
    ? applyAssignmentDone(cached)
    : await loadPublishedSchedule();
  if (usable) await syncAssignmentDone();
  else await cachePublishedSchedule(schedule);
  schedule.openings = await scheduleOpenings(schedule.slots);
  res.json(schedule);
});

function isScheduleData(value: unknown): value is ScheduleData {
  if (!value || typeof value !== 'object') return false;
  const data = value as ScheduleData;
  return Array.isArray(data.slots)
    && !!data.impact
    && typeof data.impact.jobCount === 'number'
    && typeof data.impact.mean === 'number'
    && typeof data.impact.weight === 'number'
    && typeof data.impact.gap === 'number';
}

router.put('/', (req, res) => {
  if (!isScheduleData(req.body)) {
    sendError(res, 400, 'invalid_schedule', 'השיבוץ שנשלח אינו תקין');
    return;
  }

  // TODO: write the schedule with Assignment and append an ActionLog row
  res.status(204).send();
});

router.post('/import', (req, res) => {
  const source = typeof req.body?.source === 'string' ? req.body.source.trim() : '';
  if (!source) {
    sendError(res, 400, 'missing_source', 'מקור הייבוא חסר');
    return;
  }

  // TODO: import the schedule into the database with Assignment
  res.status(204).send();
});

router.post('/run', async (req, res) => {
  const authenticationId = await requireManager(req, res);
  if (!authenticationId) return;
  let assignments = 0;
  const locked = await withScheduleLock(async () => {
    assignments = await createSchedule();
    await ActionLog.create({
      at: new Date(),
      authenticationId,
      kind: 'scheduleRun',
      applied: true,
      detail: { assignments },
    });
  });
  if (!locked) {
    sendError(res, 409, 'schedule_locked', 'השיבוץ רץ כעת. נסו שוב');
    return;
  }
  res.json({ assignments });
});

function textField(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

async function editSchedule(
  res: Response,
  authenticationId: string,
  detail: Record<string, string>,
  edit: () => Promise<void>,
) {
  let schedule: ScheduleData | null = null;
  let failure = '';
  const locked = await withScheduleLock(async () => {
    try {
      await edit();
      schedule = await publishedSchedule();
      await ActionLog.create({
        at: new Date(),
        authenticationId,
        kind: 'scheduleRequest',
        applied: true,
        detail,
      });
    } catch (error) {
      if (!(error instanceof AssignmentEditError)) throw error;
      failure = error.message;
    }
  });
  if (!locked) {
    sendError(res, 409, 'schedule_locked', 'השיבוץ רץ כעת. נסו שוב');
    return;
  }
  if (failure || !schedule) {
    sendError(res, 400, 'invalid_assignment', failure || 'השיבוץ נכשל');
    return;
  }
  res.json(schedule);
}

router.post('/assignments', async (req, res) => {
  const authenticationId = await requireManager(req, res);
  if (!authenticationId) return;
  const jobId = textField(req.body?.jobId);
  const day = textField(req.body?.day);
  const memberId = textField(req.body?.memberId);
  if (!jobId || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !memberId) {
    sendError(res, 400, 'invalid_assignment', 'השיבוץ שנשלח אינו תקין');
    return;
  }
  await editSchedule(res, authenticationId, { op: 'insert', jobId, day, memberId }, () => insertAssignment({ jobId, day, memberId }));
});

router.patch('/assignments/:id', async (req, res) => {
  const authenticationId = await requireManager(req, res);
  if (!authenticationId) return;
  const id = textField(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const memberId = textField(req.body?.memberId);
  if (!id || !memberId) {
    sendError(res, 400, 'invalid_assignment', 'השיבוץ שנשלח אינו תקין');
    return;
  }
  await editSchedule(res, authenticationId, { op: 'change', id, memberId }, () => changeAssignment(id, memberId));
});

router.delete('/assignments/:id', async (req, res) => {
  const authenticationId = await requireManager(req, res);
  if (!authenticationId) return;
  const id = textField(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  if (!id) {
    sendError(res, 400, 'invalid_assignment', 'השיבוץ שנשלח אינו תקין');
    return;
  }
  await editSchedule(res, authenticationId, { op: 'delete', id }, () => removeAssignment(id));
});

router.delete('/', async (req, res) => {
  const authenticationId = await requireManager(req, res);
  if (!authenticationId) return;
  const locked = await withScheduleLock(async () => {
    const removed = await Assignment.deleteMany({});
    await clearPublishedSchedule();
    await ActionLog.create({
      at: new Date(),
      authenticationId,
      kind: 'scheduleRun',
      applied: true,
      detail: { cleared: removed.deletedCount },
    });
  });
  if (!locked) {
    sendError(res, 409, 'schedule_locked', 'השיבוץ רץ כעת. נסו שוב');
    return;
  }
  res.status(204).send();
});

export default router;
