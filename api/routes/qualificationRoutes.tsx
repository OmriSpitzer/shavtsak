import { Router } from 'express';
import { Qualifications } from '../db/qualifications.ts';
import { sendError } from '../globals.ts';
import type { QualificationRecord } from '../../shared/systemTypes.tsx';

const router = Router();

// Return every qualification. No sign-in is required.
router.get('/', async (_req, res) => {
  try {
    const qualifications = await Qualifications.find().lean();
    const body: QualificationRecord[] = qualifications
      .map((item) => ({
        id: String(item._id),
        name: item.name,
        english: item.english,
      }))
      .sort((left, right) => left.name.localeCompare(right.name, 'he'));
    res.json(body);
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'qualifications_failed', 'טעינת ההכשרות נכשלה');
  }
});

export default router;
