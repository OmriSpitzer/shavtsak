import { Router } from 'express';
import type { UserData } from '../../shared/systemTypes.tsx';
import { User } from '../db/users.ts';
import { sendError } from '../globals.ts';
import { createHash } from 'node:crypto';
import { rmSync } from 'node:fs';

// User router
const router = Router();

// Login a registered user
router.get('/login/:id', async (req, res) => {
  // Validate the request parameters
  const id = req.params?.id && req.params?.id.trim();
  if (!id) {
    sendError(res, 400, 'missing_id', 'מספר זהות או מספר אישי לא תקין');
    return;
  }

  // Find the user in the database
  const userResult = await User.findOne({ $or: [{ u_id: id }, { m_id: id }] }).lean();
  if (!userResult) {
    sendError(res, 400, 'unknown_id', 'מספר זהות או מספר אישי לא תקין');
    return;
  }

  // Create the authentication id
  const authId = createHash('sha256')
    .update(`${userResult.u_id}-${userResult.m_id}`, 'utf8')
    .digest('hex');

  // Create the user data
  const user: UserData = {
    name: userResult.name,
    type: userResult.type,
    uId: userResult.u_id,
    mId: userResult.m_id,
    authenticationId: authId,
  };

  // TODO: add session in redis

  // Send the user data
  res.json(user);
});

// Logout a user
router.delete('/logout/:authId', (req, res) => {
  const authId = req.params?.authId && req.params?.authId.trim();


  // TODO: end the session in redis

  res.status(204).send();
});

// Return all users
router.get('/', async (_, res) => {
  const userResults = await User.find().lean();
  let users: UserData[] = [];

  for (const u of userResults) {
    // TODO: get the authentication id from redis

    users.push({
      name: u.name,
      type: u.type,
      uId: u.u_id,
      mId: u.m_id,
      authenticationId: '',
    });
  }
  res.json(users);
});

// Return a user by id
router.get('/:id', async (req, res) => {
  const id = req.params?.id && req.params?.id.trim();
  const userResult = await User.findOne({ $or: [{ u_id: id }, { m_id: id }] }).lean();

  // TODO: get the authentication id from redis
  const authenticationId = '';

  const user = userResult ? {
    name: userResult.name,
    type: userResult.type,
    uId: userResult.u_id,
    mId: userResult.m_id,
    authenticationId,
  } : null;
  res.json(user);
});

// Delete a user by id
router.delete('/:id', async (req, res) => {
  const id = req.params?.id && req.params?.id.trim();
  if (!id) {
    sendError(res, 400, 'missing_id', 'מספר זהות או מספר אישי לא תקין');
    return;
  }
  
  const result = await User.deleteOne({ $or: [{ u_id: id }, { m_id: id }] });
  if (result.deletedCount === 0) {
    sendError(res, 400, 'unknown_id', 'מספר זהות או מספר אישי לא תקין');
    return;
  }
  res.status(204).send();
});

// Update a user by id
router.put('/:id', async (req, res) => {
  const id = req.params?.id && req.params?.id.trim();
  if (!id) {
    sendError(res, 400, 'missing_id', 'מספר זהות או מספר אישי לא תקין');
    return;
  }

  const user = await User.findOneAndUpdate({ $or: [{ u_id: id }, { m_id: id }] }, req.body, { new: true }).lean();

  res.json(user);
});

export default router;
