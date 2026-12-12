import { Router } from 'express';
import { Qualifications } from '../db/qualifications.ts';
import { sendError } from '../globals.ts';

// Qualifications router
const router = Router();

// Return every qualification
router.get('/', async (_req, res) => {
  try {
    const qualifications = await Qualifications.find().lean();
    if (!qualifications) sendError(res, 500, 'qualifications_failed', 'טעינת ההכשרות נכשלה');
    if (qualifications.length === 0) sendError(res, 404, 'qualifications_empty', 'אין הכשרות');

    // Map qualifications and sort by name
    const mappedQualifications = qualifications.map((item) => ({
      id: String(item._id),
      name: item.name,
      english: item.english,
    })).sort((left, right) => left.name.localeCompare(right.name, 'he'));

    res.json(mappedQualifications);
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'qualifications_failed', 'טעינת ההכשרות נכשלה');
  }
});

export default router;
