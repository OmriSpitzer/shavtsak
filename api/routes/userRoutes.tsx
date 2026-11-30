import { Router } from 'express';
import type { UserData, UserType } from '../../shared/systemTypes.tsx';
import { User } from '../db/users.ts';
import { sendError } from '../globals.ts';

function isUserType(value: number): value is UserType {
  return value === 1 || value === 2 || value === 3;
}

const router = Router();

router.post('/login', async (req, res) => {
  const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
  if (!id) {
    sendError(res, 400, 'missing_id', 'מספר זהות או מספר אישי לא תקין');
    return;
  }

  const stored = await User.findOne({ $or: [{ u_id: id }, { m_id: id }] }).lean();
  if (!stored || !isUserType(stored.type)) {
    sendError(res, 400, 'unknown_id', 'מספר זהות או מספר אישי לא תקין');
    return;
  }
  const user: UserData = {
    name: stored.name,
    type: stored.type,
    uId: stored.u_id,
    mId: stored.m_id,
    // TODO: persist the authentication id
    authenticationId: crypto.randomUUID(),
  };
  res.json(user);
});

router.post('/logout', (_req, res) => {
  // TODO: end the session in the database
  res.status(204).send();
});

export default router;
