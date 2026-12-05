import { Router } from 'express';
import { Missions } from '../db/missions.ts';
import { sendError } from '../globals.ts';
import type { MissionRecord } from '../../shared/systemTypes.tsx';

const router = Router();

// Return every mission. No sign-in is required.
router.get('/', async (_req, res) => {
  try {
    const missions = await Missions.find().lean();
    const body: MissionRecord[] = missions
      .map((mission) => ({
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
      }))
      .sort((left, right) => left.name.localeCompare(right.name, 'he'));
    res.json(body);
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'missions_failed', 'טעינת המשימות נכשלה');
  }
});

export default router;
