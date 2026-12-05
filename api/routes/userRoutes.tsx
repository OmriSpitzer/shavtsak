import { Router } from 'express';
import { Users } from '../db/users.ts';
import { sendError } from '../globals.ts';
import type { DirectoryUser } from '../../shared/systemTypes.tsx';

// User router
const router = Router();

// Return all users
router.get('/', async (_req, res) => {
  try {
    const users = await Users.find().lean();
    const body: DirectoryUser[] = users
      .map((user) => ({
        name: user.name,
        uId: user.u_id,
        authenticationId: '',
        rank: user.rank ?? null,
        qualifications: user.qualifications ?? [],
      }))
      .sort((left, right) => left.name.localeCompare(right.name, 'he') || left.uId.localeCompare(right.uId));
    res.json(body);
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'users_failed', 'טעינת המשתמשים נכשלה');
  }
});

// Create new users
router.post('/', async (req, res) => {
  // TODO: Create a new user
});

// Return a user by id
router.get('/', async (req, res) => {
  // TODO: Get a user by id
});

// Delete a user by id
router.delete('/', async (req, res) => {
  // TODO: Delete a user by id
});

// Update a user by id
router.put('/', async (req, res) => {
  // TODO: Update a user by id
});

export default router;
