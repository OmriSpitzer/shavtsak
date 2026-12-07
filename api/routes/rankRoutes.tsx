import { Router } from 'express';
import { MilitaryRanks } from '../db/militaryRanks.ts';
import { sendError } from '../globals.ts';
import type { RankRecord } from '../../shared/systemTypes.tsx';

const router = Router();

// Return every military rank. No sign-in is required.
router.get('/', async (_req, res) => {
  try {
    const ranks = await MilitaryRanks.find().lean();
    const body: RankRecord[] = ranks
      .map((rank) => ({
        id: String(rank._id),
        name: rank.name,
        rankId: rank.rank_id,
        color: rank.color || null,
      }))
      .sort((left, right) => left.rankId - right.rankId || left.name.localeCompare(right.name, 'he'));
    res.json(body);
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'ranks_failed', 'טעינת הדרגות נכשלה');
  }
});

export default router;
