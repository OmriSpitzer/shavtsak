import { Router, type Request, type Response } from 'express';
import { Assignments } from '../db/assignments.ts';
import { Jobs } from '../db/jobs.ts';
import { Missions } from '../db/missions.ts';
import { Users } from '../db/users.ts';
import { sendError } from '../globals.ts';
import type { ScheduleData, ScheduleSlot } from '../../shared/systemTypes.tsx';

function dayKey(value: Date): string {
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}

// Schedule router
const router = Router();

// -------------------------------------------------------------------------------------------
// Schedule
// -------------------------------------------------------------------------------------------

// Get schedule. No sign-in is required.
router.get('/', async (_req: Request, res: Response) => {
  try {
    const [users, missions, assignments] = await Promise.all([
      Users.find().lean(),
      Missions.find().lean(),
      Assignments.find().lean(),
    ]);
    const names = new Map(users.map((user) => [user.u_id, user.name]));
    const missionById = new Map(missions.map((mission) => [String(mission._id), mission]));
    const slots: ScheduleSlot[] = [];
    for (const assignment of assignments) {
      const mission = missionById.get(assignment.jobId);
      if (!mission) continue;
      const timestamp = assignment.timestamp instanceof Date ? assignment.timestamp : new Date(assignment.timestamp);
      slots.push({
        id: String(assignment._id),
        jobName: mission.name,
        day: dayKey(timestamp),
        startHour: mission.startHour,
        endHour: mission.endHour,
        jobId: String(mission._id),
        memberId: assignment.memberId,
        memberName: names.get(assignment.memberId) ?? null,
        done: assignment.done,
      });
    }
    slots.sort((left, right) => left.day.localeCompare(right.day) || left.startHour.localeCompare(right.startHour));
    const body: ScheduleData = {
      slots,
      openings: [],
      impact: { jobCount: slots.length, mean: 0, weight: 0, gap: 0 },
    };
    res.json(body);
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'schedule_failed', 'טעינת השיבוץ נכשלה');
  }
});

// Create new schedule
router.post('/', async (req: Request, res: Response) => {
  // TODO: Create a new schedule
});

// Delete all assignments
router.delete('/', async (req: Request, res: Response) => {
  // TODO: Delete the schedule
});

// Fairness table, counted per user per job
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

// -------------------------------------------------------------------------------------------
// Assignments
// -------------------------------------------------------------------------------------------

// Insert assignment
router.post('/assignment/:id', async (req: Request, res: Response) => {
  // TODO: Insert an assignment
});

// Change assignment
router.patch('/assignment/:id', async (req: Request, res: Response) => {
  // TODO: Change an assignment
});

// Delete assignment
router.delete('/assignment/:id', async (req: Request, res: Response) => {
  // TODO: Delete an assignment by id
});

export default router;
