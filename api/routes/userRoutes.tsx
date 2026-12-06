import { Router } from 'express';
import { Assignments } from '../db/assignments.ts';
import { MilitaryRanks } from '../db/militaryRanks.ts';
import { Qualifications } from '../db/qualifications.ts';
import { Users } from '../db/users.ts';
import { sendError } from '../globals.ts';
import { RANKS, type DayStatus, type DirectoryUser, type Rank } from '../../shared/systemTypes.tsx';

const router = Router();

class UserError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function routeId(value: string | string[] | undefined): string {
  const id = Array.isArray(value) ? value[0] ?? '' : value ?? '';
  return decodeURIComponent(id);
}

function fail(res: Parameters<typeof sendError>[0], error: unknown, fallback: string): void {
  if (error instanceof UserError) {
    sendError(res, error.status, error.code, error.message);
    return;
  }
  if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
    sendError(res, 409, 'user_exists', 'ת.ז כבר קיימת');
    return;
  }
  console.error(error);
  sendError(res, 500, 'user_failed', fallback);
}

function daysRecord(days: unknown): Record<string, DayStatus> {
  const source = days instanceof Map ? Object.fromEntries(days) : days;
  if (!source || typeof source !== 'object') return {};
  const record: Record<string, DayStatus> = {};
  for (const [key, value] of Object.entries(source)) {
    if (value === 'home' || value === 'miluim') record[key] = value;
  }
  return record;
}

function readName(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') throw new UserError(400, 'name_missing', 'שם חסר');
  return value.trim();
}

function readId(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') throw new UserError(400, 'id_missing', 'ת.ז חסרה');
  return value.trim();
}

function readRank(value: unknown): Rank | null {
  if (value == null || value === '') return null;
  if (typeof value === 'string' && (RANKS as readonly string[]).includes(value)) return value as Rank;
  throw new UserError(400, 'rank_invalid', 'הדרגה אינה קיימת');
}

async function readQualifications(value: unknown): Promise<string[]> {
  if (value == null) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new UserError(400, 'qualifications_invalid', 'ההכשרות אינן תקינות');
  }
  const names = [...new Set(value.map((item) => item.trim()).filter((item) => item !== ''))];
  if (names.length === 0) return [];
  const found = await Qualifications.distinct('name', { name: { $in: names } });
  if (found.length !== names.length) throw new UserError(400, 'qualification_missing', 'הכשרה אינה קיימת');
  return names;
}

function readDays(value: unknown): Record<string, DayStatus> {
  if (value == null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw new UserError(400, 'days_invalid', 'הימים אינם תקינים');
  const record: Record<string, DayStatus> = {};
  for (const [key, status] of Object.entries(value)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || (status !== 'home' && status !== 'miluim')) {
      throw new UserError(400, 'days_invalid', 'הימים אינם תקינים');
    }
    record[key] = status;
  }
  return record;
}

async function rankColors(): Promise<Map<string, string | null>> {
  const ranks = await MilitaryRanks.find().lean();
  return new Map(ranks.map((rank) => [rank.name, rank.color || null]));
}

function toDirectory(user: { name: string, u_id: string, rank?: Rank | null, qualifications?: string[], days?: unknown }, colors: Map<string, string | null>): DirectoryUser {
  return {
    name: user.name,
    uId: user.u_id,
    authenticationId: '',
    rank: user.rank ?? null,
    rankColor: user.rank ? colors.get(user.rank) ?? null : null,
    qualifications: user.qualifications ?? [],
    days: daysRecord(user.days),
  };
}

// Return all users
router.get('/', async (_req, res) => {
  try {
    const [users, colors] = await Promise.all([
      Users.find().lean(),
      rankColors(),
    ]);
    const body: DirectoryUser[] = users
      .map((user) => toDirectory(user, colors))
      .sort((left, right) => left.name.localeCompare(right.name, 'he') || left.uId.localeCompare(right.uId));
    res.json(body);
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'users_failed', 'טעינת המשתמשים נכשלה');
  }
});

// Create a user. Days start empty unless the body sends them.
router.post('/', async (req, res) => {
  try {
    const name = readName(req.body?.name);
    const uId = readId(req.body?.uId);
    const rank = readRank(req.body?.rank);
    const qualifications = await readQualifications(req.body?.qualifications);
    const days = readDays(req.body?.days);
    const created = await Users.create({ name, u_id: uId, rank, qualifications, days });
    const colors = await rankColors();
    res.status(201).json(toDirectory(created, colors));
  } catch (error) {
    fail(res, error, 'יצירת המשתמש נכשלה');
  }
});

// Update a user's name, rank, qualifications, and days.
router.put('/:uId', async (req, res) => {
  try {
    const uId = routeId(req.params.uId);
    const name = readName(req.body?.name);
    const rank = readRank(req.body?.rank);
    const qualifications = await readQualifications(req.body?.qualifications);
    const days = readDays(req.body?.days);
    const updated = await Users.findOneAndUpdate(
      { u_id: uId },
      { name, rank, qualifications, days },
      { returnDocument: 'after', runValidators: true },
    ).lean();
    if (!updated) throw new UserError(404, 'user_missing', 'המשתמש אינו קיים');
    const colors = await rankColors();
    res.json(toDirectory(updated, colors));
  } catch (error) {
    fail(res, error, 'עדכון המשתמש נכשל');
  }
});

// Delete a user and the assignments that point at them.
router.delete('/:uId', async (req, res) => {
  try {
    const uId = routeId(req.params.uId);
    const removed = await Users.findOneAndDelete({ u_id: uId }).lean();
    if (!removed) throw new UserError(404, 'user_missing', 'המשתמש אינו קיים');
    await Assignments.deleteMany({ memberId: uId });
    res.status(204).end();
  } catch (error) {
    fail(res, error, 'מחיקת המשתמש נכשלה');
  }
});

export default router;
