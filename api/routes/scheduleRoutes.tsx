import { Router, type Request, type Response } from 'express';
import type { ScheduleData } from '../../shared/systemTypes.tsx';
import { ActionLog } from '../db/actionLog.ts';
import { AssignmentSchema } from '../db/assignments.ts';
import { applyAssignmentDone, loadPublishedSchedule, scheduleOpenings, syncAssignmentDone } from '../db/publishedSchedule.ts';
import { adminAuthentication, sendError } from '../globals.ts';
import { cachePublishedSchedule, clearPublishedSchedule, readCachedSchedule, withScheduleLock } from '../redis/schedule.ts';
import { createSchedule } from '../scheduler/createSchedule.ts';
import { AssignmentEditError, AssignmentManager } from '../scheduler/assigmentManager.ts';

// Schedule router
const router = Router();

// Edit the schedule
const editSchedule = async (
  res: Response, authenticationId: string, detail: Record<string, string>,
  edit: () => Promise<void>,
): Promise<void> => {
  let schedule: ScheduleData | null = null;
  let failure = '';
  const locked = await withScheduleLock(async () => {
    try {
      await edit();
      const schedule = await loadPublishedSchedule();
      await cachePublishedSchedule(schedule);
      schedule.openings = await scheduleOpenings(schedule.slots);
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

  // If locked, return error
  if (!locked) {
    sendError(res, 409, 'schedule_locked', 'השיבוץ רץ כעת. נסו שוב');
    return;
  }

  // If failure or no schedule, return error
  if (failure || !schedule) {
    sendError(res, 400, 'invalid_assignment', failure || 'השיבוץ נכשל');
    return;
  }

  // Return schedule
  res.json(schedule);
}

// Get schedule
router.get('/', async (_req: Request, res: Response) => {
  // Get redis cached schedule
  const cached = await readCachedSchedule();

  // Check if cached schedule is valid
  const isValid = !!cached && cached.slots.every((slot) => typeof slot.id === 'string' && slot.id !== '');

  // Inline done assignments or load published schedule
  const schedule = isValid ?
    applyAssignmentDone(cached) :
    await loadPublishedSchedule();

  // Redis Hit/Miss
  if (isValid) await syncAssignmentDone();
  else await cachePublishedSchedule(schedule);

  // Calculate openings
  schedule.openings = await scheduleOpenings(schedule.slots);

  res.json(schedule);
});

// Put schedule
router.put('/', (_req: Request, res: Response) => {
  // TODO: write the schedule

  res.status(204).send();
});

// Create schedule using the scheduler algorithm
router.post('/', async (req: Request, res: Response) => {
  const authenticationId = await adminAuthentication(req, res);
  if (!authenticationId) return;

  // Create the schedule by locking
  let assignmentCount = 0;
  const locked = await withScheduleLock(async () => {
    // Create the schedule
    assignmentCount = await createSchedule();

    // Create the action log
    await ActionLog.create({
      at: new Date(),
      authenticationId,
      kind: 'scheduleRun',
      applied: true,
      detail: { assignmentCount },
    });
  });

  // If locked, return error
  if (!locked) {
    sendError(res, 409, 'schedule_locked', 'השיבוץ רץ כעת. נסו שוב');
    return;
  }

  // Return number of assignments
  res.json({ assignmentCount });
});

// Delete schedule
router.delete('/', async (req: Request, res: Response) => {
  const authenticationId = await adminAuthentication(req, res);
  if (!authenticationId) return;

  // Delete the schedule by locking
  const locked = await withScheduleLock(async () => {
    // Delete all assignments
    const removed = await AssignmentSchema.deleteMany({});

    // Clear published schedule
    await clearPublishedSchedule();

    // Create the action log
    await ActionLog.create({
      at: new Date(),
      authenticationId,
      kind: 'scheduleRun',
      applied: true,
      detail: { cleared: removed.deletedCount },
    });
  });

  // If locked, return error
  if (!locked) {
    sendError(res, 409, 'schedule_locked', 'השיבוץ רץ כעת. נסו שוב');
    return;
  }

  res.status(204).send();
});

// Insert assignment
router.post('/assignments', async (req: Request, res: Response) => {
  const authenticationId = await adminAuthentication(req, res);
  if (!authenticationId) return;

  // Get the assignment details
  const jobId = typeof req.body?.jobId === 'string' ? req.body.jobId.trim() : '';
  const day = typeof req.body?.day === 'string' ? req.body.day.trim() : '';
  const memberId = typeof req.body?.memberId === 'string' ? req.body.memberId.trim() : '';

  // Validate details
  if (!jobId || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !memberId) {
    sendError(res, 400, 'invalid_assignment', 'השיבוץ שנשלח אינו תקין');
    return;
  }

  // Edit the schedule
  await editSchedule(res, authenticationId, { op: 'insert', jobId, day, memberId }, () => AssignmentManager.insert({ jobId, day, memberId }));
});

// Change assignment
router.patch('/assignments/:id', async (req: Request, res: Response) => {
  const authenticationId = await adminAuthentication(req, res);
  if (!authenticationId) return;

  // Get the assignment details
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = typeof rawId === 'string' ? rawId.trim() : '';
  const memberId = typeof req.body?.memberId === 'string' ? req.body.memberId.trim() : '';
  if (!id || !memberId) {
    sendError(res, 400, 'invalid_assignment', 'השיבוץ שנשלח אינו תקין');
    return;
  }

  // Edit the schedule
  await editSchedule(res, authenticationId, { op: 'change', id, memberId }, () => AssignmentManager.change(id, memberId));
});

// Delete assignment
router.delete('/assignments/:id', async (req: Request, res: Response) => {
  const authenticationId = await adminAuthentication(req, res);
  if (!authenticationId) return;

  // Get the assignment details
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = typeof rawId === 'string' ? rawId.trim() : '';
  if (!id) {
    sendError(res, 400, 'invalid_assignment', 'השיבוץ שנשלח אינו תקין');
    return;
  }

  // Edit the schedule
  await editSchedule(res, authenticationId, { op: 'delete', id }, () => AssignmentManager.remove(id));
});

export default router;
