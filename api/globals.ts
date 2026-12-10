import type { Response } from 'express';
import { RANKS, type ApiErrorBody } from '../shared/systemTypes.tsx';
import type { SchedulerRank } from './scheduler/types.ts';

// Milliseconds in an hour global constant
export const MILLISECONDS_IN_AN_HOUR = 60 * 60 * 1000;

// Send an error response
export function sendError(res: Response, status: number, code: string, message: string): void {
  const body: ApiErrorBody = { code, message };
  res.status(status).json(body);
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
