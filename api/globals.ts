import type { Request, Response } from 'express';
import { RANKS, type ApiErrorBody } from '../shared/systemTypes.tsx';
import { User } from './db/users.ts';
import { acceptsAuthentication, getSession } from './redis/session.ts';
import type { SchedulerRank } from './scheduler/types.ts';

// Send an error response
export function sendError(res: Response, status: number, code: string, message: string): void {
  const body: ApiErrorBody = { code, message };
  res.status(status).json(body);
}

// Require a signed-in manager (type 2 or 3). Sends the error and returns null otherwise.
export async function adminAuthentication(req: Request,res: Response): Promise<string | null> {
  const uId = req.get('uId')?.trim() ?? '';
  const authenticationId = req.get('authenticationId')?.trim() ?? '';

  // Check if the user is signed in
  if (!uId || !authenticationId) {
    sendError(res, 401, 'missing_authentication', 'נדרשת כניסה מחדש');
    return null;
  }

  // Check if the session is valid
  const session = await getSession(uId);
  if (!session || !acceptsAuthentication(session, authenticationId)) {
    sendError(res, 401, 'invalid_authentication', 'נדרשת כניסה מחדש');
    return null;
  }

  // Check if the user is an admin
  const stored = await User.findOne({ u_id: session.uId }).lean<{ type: number } | null>();
  if (!stored || stored.type === 1) {
    sendError(res, 403, 'forbidden', 'אין הרשאה לנהל משימות');
    return null;
  }

  // Return the authentication ID
  return authenticationId;
}

// Returns a map of rank names to their levels
export function rankLevels(ranks: readonly SchedulerRank[]): Map<string, number> {
  // Create a map of rank names to their levels
  const levels = new Map<string, number>(RANKS.map((name, index) => [name, index + 1]));

  // Add the ranks to the map
  for (const rank of ranks) {
    const name = rank.name.trim();
    if (name) levels.set(name, rank.rankId);
  }

  return levels;
}
