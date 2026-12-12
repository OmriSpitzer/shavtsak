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

// Convert a day string to a date
export function dayKeyToDate(value: string | undefined): Date | null {
  try {
    if (!value) return null;
    const [year, month, date] = value.split('-').map(Number);
    const dayAsDate = new Date(year, month - 1, date);

    // Check if the date is valid
    if (dayAsDate.getFullYear() !== year ||
      dayAsDate.getMonth() !== month - 1 || dayAsDate.getDate() !== date)
      return null;

    return dayAsDate;
  } catch (error) {
    return null;
  }
}

// Convert a date to a day key
export function dateToDayKey(value: Date): string {
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}

// Convert a day and time to milliseconds
export function dayTimeToMiliseconds(date: string, time: string): number {
  try {
    // Convert the date and time to milliseconds
    const [year, month, day] = date.split('-').map(Number);
    const [h, m] = time.split(':').map(Number);

    const dateTime = new Date(year, month - 1, day, h, m, 0, 0);
    return dateTime.getTime();
  } catch (error) {
    return 0;
  }
}

// Shift a day by a given amount
export function shiftDay(day: string, amount: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return dateToDayKey(new Date(year, month - 1, date + amount));
}