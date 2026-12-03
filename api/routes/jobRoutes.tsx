import mongoose from 'mongoose';
import { Router, type Request, type Response } from 'express';
import { ActionLog } from '../db/actionLog.ts';
import { AssignmentSchema } from '../db/assignments.ts';
import { Job, JobSchema } from '../db/jobs.ts';
import { loadPublishedSchedule } from '../db/publishedSchedule.ts';
import { Qualification } from '../db/qualifications.ts';
import { adminAuthentication, sendError } from '../globals.ts';
import { cachePublishedSchedule, clearPublishedSchedule } from '../redis/schedule.ts';

// Job router
const jobRouter = Router();

// Read a job from the request body
const readJob = (body: unknown, res: Response): Job | null => {
  try {
    return new Job(body);
  } catch {
    sendError(res, 400, 'invalid_job', 'המשימה אינה תקינה');
    return null;
  }
}

// Check if the qualifications exist
const qualificationsExist = async (names: string[]): Promise<boolean> => {
  if (names.length === 0) return true;

  // Check if the qualifications exist
  const known = await Qualification.find({ name: { $in: names } }).distinct('name');
  return known.length === names.length;
}

// Refresh the published schedule
const refreshPublishedSchedule = async (): Promise<void> => {
  try {
    await cachePublishedSchedule(await loadPublishedSchedule());
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    await clearPublishedSchedule().catch(() => undefined);
  }
}

// Get all jobs
jobRouter.get('/', async (req: Request, res: Response) => {
  // Check if the user is a manager
  const actor = await adminAuthentication(req, res);
  if (!actor) return;

  // Get all jobs
  const jobs = await JobSchema.find().lean();
  const records = jobs.flatMap((stored) => {
    try {
      return [new Job(stored).toJSON()];
    } catch {
      return [];
    }
  });

  // Sort the jobs by name
  records.sort((left, right) => left.name.localeCompare(right.name, 'he'));

  // Return the jobs
  res.json(records);
});

// Create a new job
jobRouter.post('/', async (req: Request, res: Response) => {
  const authenticationId = await adminAuthentication(req, res);
  if (!authenticationId) return;

  // Check if the job is valid
  const job = readJob(req.body, res);
  if (!job) return;

  // Check if the qualifications exist
  if (!(await qualificationsExist(job.qualifications))) {
    sendError(res, 400, 'invalid_job', 'המשימה אינה תקינה');
    return;
  }

  // Create the job
  const created = await JobSchema.create(job.toDocument());

  // Create the action log
  await ActionLog.create({
    at: new Date(),
    authenticationId,
    kind: 'jobs',
    applied: true,
    detail: { id: String(created._id), name: job.name },
  });

  // Return the job
  res.status(201).json(job.toJSON(created._id));
});

// Update a job
jobRouter.put('/:id', async (req: Request, res: Response) => {
  const authenticationId = await adminAuthentication(req, res);
  if (!authenticationId) return;

  // Check if the job is valid
  const id = req.params.id;
  const job = readJob(req.body, res);
  if (!job) return;

  // Check if the qualifications exist
  if (!(await qualificationsExist(job.qualifications))) {
    sendError(res, 400, 'invalid_job', 'המשימה אינה תקינה');
    return;
  }

  // Check if the job id is valid
  if (!mongoose.isValidObjectId(id)) {
    sendError(res, 404, 'unknown_job', 'המשימה לא נמצאה');
    return;
  }

  // Update the job
  const updated = await JobSchema.findByIdAndUpdate(id, job.toDocument(), { returnDocument: 'after' });
  if (!updated) {
    sendError(res, 404, 'unknown_job', 'המשימה לא נמצאה');
    return;
  }

  // Create the action log
  await ActionLog.create({
    at: new Date(),
    authenticationId,
    kind: 'jobs',
    applied: true,
    detail: { action: 'update', id, name: job.name },
  });

  // Refresh the published schedule
  await refreshPublishedSchedule();

  // Return the job
  res.json(job.toJSON(updated._id));
});

// Delete a job
jobRouter.delete('/:id', async (req: Request, res: Response) => {
  const authenticationId = await adminAuthentication(req, res);
  if (!authenticationId) return;

  // Check if the job id is valid
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    sendError(res, 404, 'unknown_job', 'המשימה לא נמצאה');
    return;
  }

  // Delete the job
  const removed = await JobSchema.findByIdAndDelete(id);
  if (!removed) {
    sendError(res, 404, 'unknown_job', 'המשימה לא נמצאה');
    return;
  }

  // Delete the assignments
  await AssignmentSchema.deleteMany({ jobId: id });

  // Create the action log
  await ActionLog.create({
    at: new Date(),
    authenticationId,
    kind: 'jobs',
    applied: true,
    detail: { action: 'delete', id, name: removed.name },
  });

  // Refresh the published schedule
  await refreshPublishedSchedule();

  // Return the job
  res.status(204).send();
});

// Get all qualifications
jobRouter.get('/qualifications', async (req: Request, res: Response) => {
  const actor = await adminAuthentication(req, res);
  if (!actor) return;

  // Get all qualifications
  const rows = await Qualification.find().lean<{ _id: unknown, name: string, english: string }[]>();
  
  // Sort the qualifications by name
  rows.sort((left, right) => left.name.localeCompare(right.name, 'he'));

  // Return the qualifications
  res.json(rows.map((row) => ({
    id: String(row._id),
    name: row.name,
    english: row.english,
  })));
});

export default jobRouter;