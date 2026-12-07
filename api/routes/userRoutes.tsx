import { Router } from 'express';
import { Assignments } from '../db/assignments.ts';
import { Jobs } from '../db/jobs.ts';
import { MilitaryRanks } from '../db/militaryRanks.ts';
import { Qualifications } from '../db/qualifications.ts';
import { Users } from '../db/users.ts';
import { sendError } from '../globals.ts';
import { type DayStatus, type DirectoryUser, type LaterStatus, type TodayStatus, type UserDirectory } from '../../shared/systemTypes.tsx';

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

function routeName(value: string | string[] | undefined): string {
  const name = Array.isArray(value) ? value[0] ?? '' : value ?? '';
  return decodeURIComponent(name);
}

function fail(res: Parameters<typeof sendError>[0], error: unknown, fallback: string): void {
  if (error instanceof UserError) {
    sendError(res, error.status, error.code, error.message);
    return;
  }
  if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
    sendError(res, 409, 'user_exists', 'שם כבר קיים');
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

function normalizeLabel(value: string): string {
  return value.trim().replace(/["'\u05F4\u201C\u201D]/g, '\u05F4');
}

async function readRank(value: unknown): Promise<string | null> {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') throw new UserError(400, 'rank_invalid', 'הדרגה אינה קיימת');
  const label = normalizeLabel(value);
  if (label === '') return null;
  const ranks = await MilitaryRanks.find().select('name').lean();
  const match = ranks.find((rank) => normalizeLabel(rank.name) === label);
  if (!match) throw new UserError(400, 'rank_invalid', 'הדרגה אינה קיימת');
  return match.name;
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

async function rankColors(): Promise<Map<string, string | null>> {
  const ranks = await MilitaryRanks.find().lean();
  return new Map(ranks.map((rank) => [rank.name, rank.color || null]));
}

function todayStatus(value: unknown): TodayStatus {
  return value === 'miluim' ? 'miluim' : 'home';
}

function laterStatus(value: unknown): LaterStatus {
  if (value === 'miluim' || value === 'go' || value === 'return') return value;
  return 'home';
}

function statusHour(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 23 ? value : 0;
}

function statusStamp(value: Date | string | null | undefined): Date | null {
  const stamp = value instanceof Date ? value : typeof value === 'string' && value !== '' ? new Date(value) : null;
  if (!stamp || Number.isNaN(stamp.getTime())) return null;
  return stamp;
}

function toDirectory(user: {
  name: string
  rank?: string | null
  qualifications?: string[]
  days?: unknown
  status?: string
  status_tomorrow?: string
  status_tomorrow_hours?: number
  status_day_after_tomorrow?: string
  status_day_after_tomorrow_hours?: number
}, colors: Map<string, string | null>): DirectoryUser {
  return {
    name: user.name,
    authenticationId: '',
    rank: user.rank ?? null,
    rankColor: user.rank ? colors.get(user.rank) ?? null : null,
    qualifications: user.qualifications ?? [],
    days: daysRecord(user.days),
    status: todayStatus(user.status),
    statusTomorrow: laterStatus(user.status_tomorrow),
    statusTomorrowHours: statusHour(user.status_tomorrow_hours),
    statusDayAfter: laterStatus(user.status_day_after_tomorrow),
    statusDayAfterHours: statusHour(user.status_day_after_tomorrow_hours),
  };
}

function latestStatusStamp(users: readonly { status_timestamp?: Date | string | null }[]): string | null {
  let latest: Date | null = null;
  for (const user of users) {
    const stamp = statusStamp(user.status_timestamp);
    if (stamp && (!latest || stamp > latest)) latest = stamp;
  }
  return latest ? latest.toISOString() : null;
}

const TODAY_STATUS: Record<string, TodayStatus> = {
  'בסיס': 'miluim',
  'בית': 'home',
}

const LATER_STATUS: Record<string, LaterStatus> = {
  'בסיס': 'miluim',
  'בית': 'home',
  'יוצא': 'go',
  'יוצא הביתה': 'go',
  'חוזר': 'return',
  'חוזר לבסיס': 'return',
}

function cellText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function onServerDay(value: Date | string | null | undefined, now: Date): boolean {
  const stamp = value instanceof Date ? value : typeof value === 'string' && value !== '' ? new Date(value) : null;
  if (!stamp || Number.isNaN(stamp.getTime())) return false;
  return stamp.getFullYear() === now.getFullYear()
    && stamp.getMonth() === now.getMonth()
    && stamp.getDate() === now.getDate();
}

// A timestamp is current when it falls on the server's current day.
function statusesAreCurrent(users: readonly { status_timestamp?: Date | string | null }[]): boolean {
  if (users.length === 0) return false;
  const now = new Date();
  return users.every((user) => onServerDay(user.status_timestamp, now));
}

function sheetColumn(header: readonly string[], label: string, from = 0): number {
  const index = header.findIndex((item, column) => column >= from && item.startsWith(label));
  if (index < 0) throw new UserError(400, 'sheet_invalid', 'הקובץ אינו תקין');
  return index;
}

function readPresence<T extends string>(value: unknown, allowed: Record<string, T>, who: string): T {
  const status = allowed[cellText(value)];
  if (!status) throw new UserError(400, 'status_invalid', `הנוכחות של ${who} אינה תקינה`);
  return status;
}

function readHour(value: unknown, who: string, required: boolean): number {
  if (typeof value === 'number' && value > 0 && value < 1) return readHour(Math.round(value * 24), who, required);
  const text = cellText(value);
  if (text === '') {
    if (required) throw new UserError(400, 'hour_missing', `שעת היציאה/חזרה של ${who} חסרה`);
    return 0;
  }
  const hour = /^\d{1,2}:\d{2}$/.test(text) ? Number(text.slice(0, text.indexOf(':'))) : Number(text);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new UserError(400, 'hour_invalid', `שעת היציאה/חזרה של ${who} אינה תקינה`);
  }
  return hour;
}

type StatusUpdate = {
  name: string
  status: 'home' | 'miluim'
  status_tomorrow: LaterStatus
  status_tomorrow_hours: number
  status_day_after_tomorrow: LaterStatus
  status_day_after_tomorrow_hours: number
}

function readStatusRows(rows: unknown, people: readonly { name: string }[]): StatusUpdate[] {
  if (!Array.isArray(rows) || rows.length === 0 || rows.some((row) => !Array.isArray(row))) {
    throw new UserError(400, 'sheet_invalid', 'הקובץ אינו תקין');
  }
  const header = (rows[0] as unknown[]).map(cellText);
  const nameCol = sheetColumn(header, 'חייל');
  sheetColumn(header, 'מספר אישי');
  const todayCol = sheetColumn(header, 'נוכחות היום');
  const tomorrowCol = sheetColumn(header, 'נוכחות למחר');
  const tomorrowHourCol = sheetColumn(header, 'שעת יציאה/חזרה');
  const afterCol = sheetColumn(header, 'נוכחות ליום שאחרי');
  const afterHourCol = sheetColumn(header, 'שעת יציאה/חזרה', tomorrowHourCol + 1);
  const byName = new Map(people.map((person) => [person.name, person]));
  const updates: StatusUpdate[] = [];
  const seen = new Set<string>();
  for (const row of rows.slice(1) as unknown[][]) {
    const name = cellText(row[nameCol]);
    if (name === '') continue;
    const todayText = cellText(row[todayCol]);
    const tomorrowText = cellText(row[tomorrowCol]);
    const afterText = cellText(row[afterCol]);
    if (todayText === '' && tomorrowText === '' && afterText === '') continue;
    const status = readPresence(todayText, TODAY_STATUS, name);
    const statusTomorrow = readPresence(tomorrowText, LATER_STATUS, name);
    const statusAfter = readPresence(afterText, LATER_STATUS, name);
    const person = byName.get(name);
    if (!person) throw new UserError(400, 'user_missing', `${name} אינו קיים`);
    if (seen.has(person.name)) throw new UserError(400, 'user_duplicate', `${name} מופיע יותר מפעם אחת`);
    seen.add(person.name);
    updates.push({
      name: person.name,
      status,
      status_tomorrow: statusTomorrow,
      status_tomorrow_hours: readHour(row[tomorrowHourCol], name, statusTomorrow === 'go' || statusTomorrow === 'return'),
      status_day_after_tomorrow: statusAfter,
      status_day_after_tomorrow_hours: readHour(row[afterHourCol], name, statusAfter === 'go' || statusAfter === 'return'),
    });
  }
  return updates;
}

// Return all users
router.get('/', async (_req, res) => {
  try {
    const [users, colors] = await Promise.all([
      Users.find().lean(),
      rankColors(),
    ]);
    const body: UserDirectory = {
      users: users
        .map((user) => toDirectory(user, colors))
        .sort((left, right) => left.name.localeCompare(right.name, 'he')),
      statusCurrent: statusesAreCurrent(users),
      statusUpdatedAt: latestStatusStamp(users),
    };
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
    const rank = await readRank(req.body?.rank);
    const qualifications = await readQualifications(req.body?.qualifications);
    const created = await Users.create({ name, rank, qualifications });
    const colors = await rankColors();
    res.status(201).json(toDirectory(created, colors));
  } catch (error) {
    fail(res, error, 'יצירת המשתמש נכשלה');
  }
});

// Update a user's name, rank, qualifications, and days.
router.put('/:name', async (req, res) => {
  try {
    const currentName = routeName(req.params.name);
    if (currentName === '') throw new UserError(404, 'user_missing', 'המשתמש אינו קיים');
    const name = readName(req.body?.name);
    const rank = await readRank(req.body?.rank);
    const qualifications = await readQualifications(req.body?.qualifications);
    const updated = await Users.findOneAndUpdate(
      { name: currentName },
      { name, rank, qualifications },
      { returnDocument: 'after', runValidators: true },
    ).lean();
    if (!updated) throw new UserError(404, 'user_missing', 'המשתמש אינו קיים');
    if (name !== currentName) {
      await Assignments.updateMany({ memberId: currentName }, { $set: { memberId: name } });
    }
    const colors = await rankColors();
    res.json(toDirectory(updated, colors));
  } catch (error) {
    fail(res, error, 'עדכון המשתמש נכשל');
  }
});

// Delete a user and the assignments that point at them.
router.delete('/:name', async (req, res) => {
  try {
    const name = routeName(req.params.name);
    if (name === '') throw new UserError(404, 'user_missing', 'המשתמש אינו קיים');
    const removed = await Users.findOneAndDelete({ name }).lean();
    if (!removed) throw new UserError(404, 'user_missing', 'המשתמש אינו קיים');
    await Assignments.deleteMany({ memberId: name });
    res.status(204).end();
  } catch (error) {
    fail(res, error, 'מחיקת המשתמש נכשלה');
  }
});

type UserImportRow = {
  name: string
  rank: string | null
  qualifications: string[]
}

function markedJob(value: unknown): boolean {
  const text = cellText(value).toLowerCase();
  return text === 'v';
}

function readImportRows(
  rows: unknown,
  ranks: ReadonlyMap<string, string>,
  jobs: ReadonlyMap<string, string>,
): UserImportRow[] {
  if (!Array.isArray(rows) || rows.length === 0 || rows.some((row) => !Array.isArray(row))) {
    throw new UserError(400, 'sheet_invalid', 'הקובץ אינו תקין');
  }
  const header = (rows[0] as unknown[]).map(cellText);
  const nameCol = sheetColumn(header, 'חייל');
  const rankCol = sheetColumn(header, 'תפקיד');
  const jobCols: { index: number, name: string }[] = [];
  for (let index = 0; index < header.length; index += 1) {
    if (index === nameCol || index === rankCol) continue;
    const label = header[index];
    if (label === '') continue;
    const job = jobs.get(normalizeLabel(label));
    if (!job) throw new UserError(400, 'job_missing', `המשימה ${label} אינה קיימת`);
    jobCols.push({ index, name: job });
  }
  const imports: UserImportRow[] = [];
  const seen = new Set<string>();
  for (const row of rows.slice(1) as unknown[][]) {
    const name = cellText(row[nameCol]);
    if (name === '') continue;
    if (seen.has(name)) throw new UserError(400, 'user_duplicate', `${name} מופיע יותר מפעם אחת`);
    seen.add(name);
    const rankText = cellText(row[rankCol]);
    let rank: string | null = null;
    if (rankText !== '') {
      rank = ranks.get(normalizeLabel(rankText)) ?? null;
      if (!rank) throw new UserError(400, 'rank_invalid', `הדרגה של ${name} אינה קיימת`);
    }
    const qualifications = jobCols
      .filter((job) => markedJob(row[job.index]))
      .map((job) => job.name);
    imports.push({ name, rank, qualifications });
  }
  return imports;
}

// Import users from import_users. A v marks a job the person holds.
router.post('/import', async (req, res) => {
  try {
    const [people, ranks, jobs] = await Promise.all([
      Users.find().select('name').lean(),
      MilitaryRanks.find().select('name').lean(),
      Jobs.find().select('name').lean(),
    ]);
    const rankByLabel = new Map(ranks.map((rank) => [normalizeLabel(rank.name), rank.name]));
    const jobByLabel = new Map(jobs.map((job) => [normalizeLabel(job.name), job.name]));
    const rows = readImportRows(req.body?.rows, rankByLabel, jobByLabel);
    const known = new Set(people.map((person) => person.name));
    let created = 0;
    let updated = 0;
    const writes = [];
    for (const row of rows) {
      if (known.has(row.name)) {
        writes.push({
          updateOne: {
            filter: { name: row.name },
            update: { $set: { rank: row.rank, qualifications: row.qualifications } },
          },
        });
        updated += 1;
        continue;
      }
      writes.push({
        insertOne: {
          document: {
            name: row.name,
            rank: row.rank,
            qualifications: row.qualifications,
          },
        },
      });
      known.add(row.name);
      created += 1;
    }
    if (writes.length > 0) await Users.bulkWrite(writes);
    res.json({ created, updated });
  } catch (error) {
    fail(res, error, 'הייבוא נכשל');
  }
});

// Import דוח 1. Update statuses for people who already exist.
router.post('/statuses', async (req, res) => {
  try {
    const people = await Users.find().select('name').lean();
    const updates = readStatusRows(req.body?.rows, people);
    const now = new Date();
    if (updates.length > 0) {
      await Users.bulkWrite(updates.map((item) => ({
        updateOne: {
          filter: { name: item.name },
          update: {
            $set: {
              status: item.status,
              status_tomorrow: item.status_tomorrow,
              status_tomorrow_hours: item.status_tomorrow_hours,
              status_day_after_tomorrow: item.status_day_after_tomorrow,
              status_day_after_tomorrow_hours: item.status_day_after_tomorrow_hours,
              status_timestamp: now,
            },
          },
        },
      })));
    }
    res.json({ updated: updates.length });
  } catch (error) {
    fail(res, error, 'הייבוא נכשל');
  }
});
export default router;
