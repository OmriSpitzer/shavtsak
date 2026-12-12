import { Router } from 'express';
import { MilitaryRanks } from '../db/militaryRanks.ts';
import { sendError } from '../globals.ts';

// Ranks router
const router = Router();

// Return every military rank
router.get('/', async (_req, res) => {
  try {
    const ranks = await MilitaryRanks.find().lean();
    if (!ranks) sendError(res, 500, 'ranks_failed', 'טעינת הדרגות נכשלה');
    if (ranks.length === 0) sendError(res, 404, 'ranks_empty', 'אין דרגות משרדיות');

    // Map ranks and sort by rankId and name
    const mappedRanks = ranks.map((rank) => ({
      id: String(rank._id),
      name: rank.name,
      rankId: rank.rank_id,
      color: rank.color || null,
    })).sort((l, r) => l.rankId - r.rankId || l.name.localeCompare(r.name, 'he'));

    res.json(mappedRanks);
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'ranks_failed', 'טעינת הדרגות נכשלה');
  }
});

export default router;
