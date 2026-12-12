import { Router, type Response } from 'express';
import { Assignments } from '../db/assignments.ts';
import { Jobs } from '../db/jobs.ts';
import { memberCounts, Mission, Missions } from '../db/missions.ts';
import { MilitaryRanks } from '../db/militaryRanks.ts';
import { sendError } from '../globals.ts';
import type { MissionRecord } from '../../shared/systemTypes.tsx';

// Missions router
const router = Router();

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
//                                               UTILITY FUNCTIONS
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

// Map a mission to a record
const toRecord = (
  mission: {
    _id: unknown, name: string, jobId: string, startDate: string, endDate: string,
    weekdays: MissionRecord['weekdays'], requiredMembers?: number, minMembers?: number, maxMembers?: number, startHour: string,
    endHour: string, minRank: MissionRecord['minRank'], maxRank: MissionRecord['maxRank'],
    qualifications?: string[], requireBreak: boolean, preferLastPatrol?: boolean
  }): MissionRecord => {
  const counts = memberCounts(mission) ?? { minMembers: 1, maxMembers: 1 };
  return {
    id: String(mission._id),
    name: mission.name,
    jobId: mission.jobId,
    startDate: mission.startDate,
    endDate: mission.endDate,
    weekdays: mission.weekdays,
    minMembers: counts.minMembers,
    maxMembers: counts.maxMembers,
    startHour: mission.startHour,
    endHour: mission.endHour,
    minRank: mission.minRank,
    maxRank: mission.maxRank,
    qualifications: mission.qualifications ?? [],
    requireBreak: mission.requireBreak,
    preferLastPatrol: mission.preferLastPatrol === true,
  };
}

// A fairness job must exist, and the minimum rank must sit at or below the maximum
const rejectMission = async (res: Response, mission: Mission): Promise<boolean> => {
  if (!mission.jobId.match(/^[a-fA-F0-9]{24}$/)) {
    sendError(res, 400, 'job_missing', 'התפקיד לא נמצא');
    return true;
  }
  const job = await Jobs.findById(mission.jobId).select({ _id: 1 }).lean();
  if (!job) {
    sendError(res, 400, 'job_missing', 'התפקיד לא נמצא');
    return true;
  }

  const ranks = await MilitaryRanks.find().select({ name: 1, rank_id: 1 }).lean();
  const level = new Map(ranks.map((rank) => [rank.name, rank.rank_id]));
  const min = level.get(mission.minRank);
  const max = level.get(mission.maxRank);
  if (min === undefined || max === undefined) {
    sendError(res, 400, 'rank_missing', 'הדרגה אינה קיימת');
    return true;
  }
  if (min > max) {
    sendError(res, 400, 'bad_rank', 'הדרגה המזערית גבוהה מהמרבית');
    return true;
  }
  return false;
}

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
//                                                MISSION ROUTES
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

// Return every mission
router.get('/', async (_req, res) => {
  try {
    const missions = await Missions.find().lean();

    // Map missions and sort by name
    const mappedMissions = missions
      .map((mission) => toRecord(mission))
      .sort((l, r) => l.name.localeCompare(r.name, 'he'));

    res.json(mappedMissions);
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'missions_failed', 'טעינת המשימות נכשלה');
  }
});

// Create a mission.
router.post('/', async (req, res) => {
  try {
    // Validate the mission
    const mission = new Mission(req.body);
    if (await rejectMission(res, mission)) return;

    // Create the mission
    const created = await Missions.create(mission.toDocument());
    res.status(201).json(mission.toJSON(created._id));
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'mission_failed', 'יצירת המשימה נכשלה');
  }
});

// Update a mission by id.
router.put('/:id', async (req, res) => {
  try {
    const missionId = String(req.params.id || '').trim();
    if (!missionId.match(/^[a-fA-F0-9]{24}$/)) return sendError(res, 404, 'mission_missing', 'המשימה אינה קיימת');

    // Validate the mission
    const mission = new Mission(req.body);
    if (await rejectMission(res, mission)) return;

    // Update the mission
    const updated = await Missions.findByIdAndUpdate(missionId, mission.toDocument(), { new: true, runValidators: true }).lean();

    // Check if the mission was updated
    if (!updated) return sendError(res, 404, 'mission_missing', 'המשימה אינה קיימת');
    res.json(toRecord(updated));
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'mission_failed', 'עדכון המשימה נכשלה');
  }
});

// Delete a mission and its assignments
router.delete('/:id', async (req, res) => {
  try {
    const missionId = String(req.params.id || '').trim();
    if (!missionId.match(/^[a-fA-F0-9]{24}$/)) return sendError(res, 404, 'mission_missing', 'המשימה אינה קיימת');

    // Delete the mission
    const removed = await Missions.findByIdAndDelete(missionId).lean();
    if (!removed) return sendError(res, 404, 'mission_missing', 'המשימה אינה קיימת');

    await Assignments.deleteMany({ jobId: missionId });
    res.status(204).end();
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'mission_failed', 'מחיקת המשימה נכשלה');
  }
});

export default router;
