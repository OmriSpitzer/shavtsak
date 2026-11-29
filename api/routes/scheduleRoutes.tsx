import { Router } from 'express';
import mongoose from 'mongoose';
import type { ScheduleData } from '../../shared/systemTypes.tsx';
import { Assignment } from '../db/assignments.ts';
import { Job } from '../db/jobs.ts';
import { User } from '../db/users.ts';
import { ActionLog } from '../db/actionLog.ts';
import { sendError } from '../globals.ts';

const PREDEFINED_SCHEDULE: ScheduleData = {
  slots: [
    {
      jobName: 'שמירה',
      day: '2026-01-01',
      startHour: '08:00',
      endHour: '16:00',
      memberName: 'דנה לוי',
    },
  ],
  impact: {
    jobCount: 1,
    mean: 1,
    weight: 1,
    gap: 0,
  },
};

async function scheduleFromDatabase(): Promise<ScheduleData> {
  const [assignments, jobs, users] = await Promise.all([
    Assignment.find().lean(),
    Job.find().lean(),
    User.find().lean(),
  ]);

  const slots = assignments.map((assignment) => {
    const job = jobs.find((item) => String(item._id) === assignment.jobId);
    const member = users.find((item) => item.u_id === assignment.memberId);
    return {
      jobName: job?.name ?? '',
      day: assignment.day,
      startHour: job?.startHour ?? '',
      endHour: job?.endHour ?? '',
      memberName: member?.name ?? null,
    };
  });

  // TODO: fill impact from the scheduling algorithm
  return {
    slots,
    impact: {
      jobCount: slots.filter((slot) => slot.memberName).length,
      mean: 0,
      weight: 1,
      gap: 0,
    },
  };
}

const router = Router();

router.get('/', async (_req, res) => {
  if (mongoose.connection.readyState === 1) {
    res.json(await scheduleFromDatabase());
    return;
  }

  // TODO: read the schedule from the database
  res.json(PREDEFINED_SCHEDULE);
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
  void Assignment.modelName;
  void ActionLog.modelName;
  res.status(204).send();
});

router.post('/import', (req, res) => {
  const source = typeof req.body?.source === 'string' ? req.body.source.trim() : '';
  if (!source) {
    sendError(res, 400, 'missing_source', 'מקור הייבוא חסר');
    return;
  }

  // TODO: import the schedule into the database with Assignment
  void Assignment.modelName;
  res.status(204).send();
});

router.post('/run', (_req, res) => {
  // TODO: run the scheduling algorithm and store the result with Assignment
  void Assignment.modelName;
  void ActionLog.modelName;
  res.status(204).send();
});

export default router;
