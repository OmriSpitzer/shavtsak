import { Router } from 'express';
import { Assignments } from '../db/assignments.ts';
import { Jobs } from '../db/jobs.ts';
import { MilitaryRanks } from '../db/militaryRanks.ts';
import { Mission, Missions } from '../db/missions.ts';
import { Qualifications } from '../db/qualifications.ts';
import { sendError } from '../globals.ts';
import type { MissionRecord } from '../../shared/systemTypes.tsx';

const router = Router();
const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

class MissionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function routeId(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function fail(res: Parameters<typeof sendError>[0], error: unknown, fallback: string): void {
  if (error instanceof MissionError) {
    sendError(res, error.status, error.code, error.message);
    return;
  }
  if (error instanceof TypeError) {
    sendError(res, 400, 'mission_invalid', 'המשימה אינה תקינה');
    return;
  }
  console.error(error);
  sendError(res, 500, 'mission_failed', fallback);
}

async function readMission(body: unknown, id = ''): Promise<Mission> {
  const raw = body && typeof body === 'object' ? { ...body, ...(id ? { _id: id } : {}) } : body;
  const mission = new Mission(raw);
  if (!OBJECT_ID.test(mission.jobId) || !(await Jobs.findById(mission.jobId).lean())) {
    throw new MissionError(400, 'job_missing', 'התפקיד אינו קיים');
  }
  const ranks = await MilitaryRanks.find().select('name rank_id').lean();
  const byName = new Map(ranks.map((rank) => [rank.name, rank.rank_id]));
  const minRankId = byName.get(mission.minRank);
  const maxRankId = byName.get(mission.maxRank);
  if (minRankId === undefined || maxRankId === undefined) {
    throw new MissionError(400, 'rank_invalid', 'הדרגה אינה קיימת');
  }
  if (minRankId > maxRankId) {
    throw new MissionError(400, 'rank_range_invalid', 'הדרגה המזערית גבוהה מהמרבית');
  }
  if (mission.qualifications.length > 0) {
    const found = await Qualifications.distinct('name', { name: { $in: mission.qualifications } });
    if (found.length !== mission.qualifications.length) {
      throw new MissionError(400, 'qualification_missing', 'הכשרה אינה קיימת');
    }
  }
  return mission;
}

function toRecord(mission: { _id: unknown, name: string, jobId: string, startDate: string, endDate: string, weekdays: MissionRecord['weekdays'], requiredMembers: number, startHour: string, endHour: string, minRank: MissionRecord['minRank'], maxRank: MissionRecord['maxRank'], qualifications?: string[], requireBreak: boolean }): MissionRecord {
  return {
    id: String(mission._id),
    name: mission.name,
    jobId: mission.jobId,
    startDate: mission.startDate,
    endDate: mission.endDate,
    weekdays: mission.weekdays,
    requiredMembers: mission.requiredMembers,
    startHour: mission.startHour,
    endHour: mission.endHour,
    minRank: mission.minRank,
    maxRank: mission.maxRank,
    qualifications: mission.qualifications ?? [],
    requireBreak: mission.requireBreak,
  };
}

// Return every mission. No sign-in is required.
router.get('/', async (_req, res) => {
  try {
    const missions = await Missions.find().lean();
    const body: MissionRecord[] = missions
      .map((mission) => toRecord(mission))
      .sort((left, right) => left.name.localeCompare(right.name, 'he'));
    res.json(body);
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'missions_failed', 'טעינת המשימות נכשלה');
  }
});

// Create a mission.
router.post('/', async (req, res) => {
  try {
    const mission = await readMission(req.body);
    const created = await Missions.create(mission.toDocument());
    res.status(201).json(mission.toJSON(created._id));
  } catch (error) {
    fail(res, error, 'יצירת המשימה נכשלה');
  }
});

// Update a mission by id.
router.put('/:id', async (req, res) => {
  try {
    const id = routeId(req.params.id);
    if (!OBJECT_ID.test(id)) throw new MissionError(404, 'mission_missing', 'המשימה אינה קיימת');
    const mission = await readMission(req.body, id);
    const updated = await Missions.findByIdAndUpdate(id, mission.toDocument(), { new: true, runValidators: true }).lean();
    if (!updated) throw new MissionError(404, 'mission_missing', 'המשימה אינה קיימת');
    res.json(toRecord(updated));
  } catch (error) {
    fail(res, error, 'עדכון המשימה נכשל');
  }
});

// Delete a mission and the assignments that point at it.
router.delete('/:id', async (req, res) => {
  try {
    const id = routeId(req.params.id);
    if (!OBJECT_ID.test(id)) throw new MissionError(404, 'mission_missing', 'המשימה אינה קיימת');
    const removed = await Missions.findByIdAndDelete(id).lean();
    if (!removed) throw new MissionError(404, 'mission_missing', 'המשימה אינה קיימת');
    await Assignments.deleteMany({ jobId: id });
    res.status(204).end();
  } catch (error) {
    fail(res, error, 'מחיקת המשימה נכשלה');
  }
});

export default router;
