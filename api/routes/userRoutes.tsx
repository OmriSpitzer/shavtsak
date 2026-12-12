import { Router } from 'express';
import { Assignments } from '../db/assignments.ts';
import { Jobs } from '../db/jobs.ts';
import { MilitaryRanks } from '../db/militaryRanks.ts';
import { Users, type UserDocuments } from '../db/users.ts';
import { sendError } from '../globals.ts';
import { type DirectoryUser, type LaterStatus } from '../../shared/systemTypes.tsx';

// Users router
const router = Router();

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
//                                               UTILITY FUNCTIONS
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

// Map a user to a directory user
const toDirectory = async (user: UserDocuments): Promise<DirectoryUser> => {
  const colors = await rankColors();
  const days = user.days instanceof Map ? Object.fromEntries(user.days) : user.days ?? {};

  return {
    name: user.name,
    authenticationId: '',
    rank: user.rank ?? null,
    rankColor: user.rank ? colors.get(user.rank) ?? null : null,
    qualifications: user.qualifications ?? [],
    days,
    status: user.status ?? 'home',
    statusHours: user.status_hours ?? 0,
    statusTomorrow: user.status_tomorrow ?? 'home',
    statusTomorrowHours: user.status_tomorrow_hours ?? 0,
    statusDayAfter: user.status_day_after_tomorrow ?? 'home',
    statusDayAfterHours: user.status_day_after_tomorrow_hours ?? 0,
    statusTimestamp: user.status_timestamp ? new Date(user.status_timestamp).toISOString() : null,
  };
};

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
//                                                   USER ROUTES
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

// Return all users
router.get('/', async (_req, res) => {
  try {
    const users = await Users.find().lean();

    // Generate the current and latest statuses
    let latest: Date | null = null;
    const now = new Date();
    for (const user of users) {
      const raw = user.status_timestamp;
      const stamp = raw == null ? null : new Date(raw);
      if (stamp != null && !Number.isNaN(stamp.getTime()) && (!latest || stamp > latest)) latest = stamp;
    }
    const statusCurrent = latest != null && now < reportDeadline(latest);

    // Map users to sorted directory users
    const directoryUsers = await Promise.all(users
      .map((user) => toDirectory(user as UserDocuments)));
    directoryUsers.sort((left, right) => left.name.localeCompare(right.name, 'he'))

    res.json({ users: directoryUsers, statusCurrent, statusUpdatedAt: latest ? latest.toISOString() : null });
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'users_failed', 'טעינת המשתמשים נכשלה');
  }
});

// Create a user
router.post('/', async (req, res) => {
  try {
    // Read the name
    const name = req.body?.name ?? '';
    if (name === '') return sendError(res, 400, 'name_missing', 'שם חסר');

    // Read the rank
    const rawRank = req.body?.rank;
    const rank = rawRank == null || String(rawRank).trim() === '' ? null : normalizeLabel(String(rawRank));

    // Read qualifications
    const qualifications = req.body?.qualifications ?? [];

    // Create the user
    const created = await Users.create({ name, rank, qualifications });

    res.status(201).json(await toDirectory(created as UserDocuments));
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'user_failed', 'יצירת המשתמש נכשלה');
  }
});

// Update a user
router.put('/:name', async (req, res) => {
  try {
    // Read the current name
    const currentName = decodeURIComponent(req.params.name ?? '');
    if (currentName === '') return sendError(res, 404, 'user_missing', 'המשתמש אינו קיים');

    // Read the new name
    const changeName = req.body?.name ?? '';
    if (changeName === '') return sendError(res, 400, 'name_missing', 'שם חסר');

    // Read the rank
    const rawRank = req.body?.rank;
    const rank = rawRank == null || String(rawRank).trim() === '' ? null : normalizeLabel(String(rawRank));

    // Read qualifications
    const qualifications = req.body?.qualifications ?? [];

    // Update the user
    const updatedUser = await Users.findOneAndUpdate(
      { name: currentName },
      { name: changeName, rank, qualifications },
      { returnDocument: 'after', runValidators: true },
    ).lean();

    // Check if the user was found
    if (!updatedUser) return sendError(res, 404, 'user_missing', 'המשתמש אינו קיים');

    // Update the assignments
    if (changeName !== currentName) {
      await Assignments.updateMany({ memberId: currentName }, { $set: { memberId: changeName } });
    }

    res.json(await toDirectory(updatedUser as UserDocuments));
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'user_failed', 'עדכון המשתמש נכשל');
  }
});

// Delete a user and the assignments that point at them.
router.delete('/:name', async (req, res) => {
  try {
    // Read the name
    const name = decodeURIComponent(req.params.name ?? '');
    if (name === '') return sendError(res, 404, 'user_missing', 'המשתמש אינו קיים');

    // Delete the user
    const removedUser = await Users.findOneAndDelete({ name }).lean();
    if (!removedUser) return sendError(res, 404, 'user_missing', 'המשתמש אינו קיים');

    // Delete the assignments associated with the user
    await Assignments.deleteMany({ memberId: name });

    res.status(204).end();
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'user_failed', 'מחיקת המשתמש נכשלה');
  }
});

// Import דוח 1 that contains statuses for people who already exist
router.post('/statuses', async (req, res) => {
  try {
    const selectedFields = 'name status status_hours status_timestamp status_tomorrow status_tomorrow_hours status_day_after_tomorrow status_day_after_tomorrow_hours'
    const users = await Users.find().select(selectedFields).lean();
    const updates = readStatusRows(req.body?.rows, users);
    const now = new Date();

    // Update the users
    if (updates.length > 0) {
      await Users.bulkWrite(updates.map((item) => ({
        updateOne: {
          filter: { name: item.name },
          update: {
            $set: {
              status: item.status,
              status_hours: item.status_hours,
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
    if (error instanceof SheetError) return sendError(res, 400, 'sheet_invalid', error.message);
    sendError(res, 500, 'statuses_failed', 'עדכון הנוכחויות נכשל');
  }
});

// Import users from excel sheet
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
    if (error instanceof SheetError) return sendError(res, 400, 'sheet_invalid', error.message);
    sendError(res, 500, 'import_failed', 'הייבוא נכשל');
  }
});









// Hebrew normalization
const normalizeLabel = (value: string): string => {
  return value.trim().replace(/["'\u05F4\u201C\u201D]/g, '\u05F4');
}

// Get all rank with their colors as map
const rankColors = async (): Promise<Map<string, string | null>> => {
  const ranks = await MilitaryRanks.find().select('name color').lean();
  return new Map(ranks.map((rank) => [rank.name, rank.color || null]));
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

class SheetError extends Error {}

function sheetColumn(header: readonly string[], label: string, from = 0): number {
  const index = header.findIndex((item, column) => column >= from && item.startsWith(label));
  // if (index < 0) sendError(res, 400, 'sheet_invalid', 'הקובץ אינו תקין');
  if (index < 0) throw new SheetError('הקובץ אינו תקין');
  return index;
}

function readPresence<T extends string>(value: unknown, allowed: Record<string, T>, who: string): T {
  const status = allowed[cellText(value)];
  // if (!status) sendError(res, 400, 'status_invalid', `הנוכחות של ${who} אינה תקינה`);
  if (!status) throw new SheetError(`הנוכחות של ${who} אינה תקינה`);
  return status;
}

function readHour(value: unknown, who: string, required: boolean): number {
  if (typeof value === 'number' && value > 0 && value < 1) return readHour(Math.floor(value * 24 + 1e-9), who, required);
  const text = cellText(value);
  if (text === '') {
    // if (required) sendError(res, 400, 'hour_missing', `שעת היציאה/חזרה של ${who} חסרה`);
    if (required) throw new SheetError(`שעת היציאה/חזרה של ${who} חסרה`);
    return 0;
  }
  const hour = /^\d{1,2}:\d{2}$/.test(text) ? Number(text.slice(0, text.indexOf(':'))) : Number(text);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    // sendError(res, 400, 'hour_invalid', `שעת היציאה/חזרה של ${who} אינה תקינה`);
    throw new SheetError(`שעת היציאה/חזרה של ${who} אינה תקינה`);
  }
  return hour;
}

type StatusUpdate = {
  name: string
  status: LaterStatus
  status_hours: number
  status_tomorrow: LaterStatus
  status_tomorrow_hours: number
  status_day_after_tomorrow: LaterStatus
  status_day_after_tomorrow_hours: number
}

type PreviousStatus = {
  name: string
  status?: string
  status_hours?: number
  status_timestamp?: Date | null
  status_tomorrow?: string
  status_tomorrow_hours?: number
  status_day_after_tomorrow?: string
  status_day_after_tomorrow_hours?: number
}

// Newest דוח 1 stays current until 16:00 on the next calendar day
function reportDeadline(latest: Date): Date {
  return new Date(latest.getFullYear(), latest.getMonth(), latest.getDate() + 1, 16, 0, 0, 0);
}

function calendarOffset(from: Date, to: Date): number {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.round((end - start) / 86400000);
}

function plannedHour(status: string | undefined, hour: number | undefined): number | null {
  if (status !== 'go' && status !== 'return') return null;
  if (typeof hour !== 'number' || !Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  return hour;
}

// Today's column has no hour. The last report stored the leave or return hour for this calendar day.
function hourFromLastReport(person: PreviousStatus, today: Date, status: LaterStatus): number {
  if (status !== 'go' && status !== 'return') return 0;
  const stamp = person.status_timestamp;
  if (!stamp) return 0;
  const from = stamp instanceof Date ? stamp : new Date(stamp);
  if (Number.isNaN(from.getTime())) return 0;
  const offset = calendarOffset(from, today);
  if (offset === 0) return plannedHour(person.status, person.status_hours) ?? 0;
  if (offset === 1) return plannedHour(person.status_tomorrow, person.status_tomorrow_hours) ?? 0;
  if (offset === 2) return plannedHour(person.status_day_after_tomorrow, person.status_day_after_tomorrow_hours) ?? 0;
  return 0;
}

function readStatusRows(rows: unknown, people: readonly PreviousStatus[], today = new Date()): StatusUpdate[] {
  if (!Array.isArray(rows) || rows.length === 0 || rows.some((row) => !Array.isArray(row))) {
    // sendError(res, 400, 'sheet_invalid', 'הקובץ אינו תקין');
    throw new SheetError('הקובץ אינו תקין');
  }
  const header = (rows[0] as unknown[]).map(cellText);
  const nameCol = sheetColumn(header, 'חייל');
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
    const status = readPresence(todayText, LATER_STATUS, name);
    const statusTomorrow = readPresence(tomorrowText, LATER_STATUS, name);
    const statusAfter = readPresence(afterText, LATER_STATUS, name);
    const person = byName.get(name);
    if (!person) // sendError(res, 400, 'user_missing', `${name} אינו קיים`);
      throw new SheetError(`${name} אינו קיים`);
    if (seen.has(person.name)) // sendError(res, 400, 'user_duplicate', `${name} מופיע יותר מפעם אחת`);
      throw new SheetError(`${name} מופיע יותר מפעם אחת`);
    seen.add(person.name);
    updates.push({
      name: person.name,
      status,
      status_hours: hourFromLastReport(person, today, status),
      status_tomorrow: statusTomorrow,
      status_tomorrow_hours: readHour(row[tomorrowHourCol], name, statusTomorrow === 'go' || statusTomorrow === 'return'),
      status_day_after_tomorrow: statusAfter,
      status_day_after_tomorrow_hours: readHour(row[afterHourCol], name, statusAfter === 'go' || statusAfter === 'return'),
    });
  }
  if (updates.length === 0) throw new SheetError('הקובץ אינו תקין');
  return updates;
}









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
    // sendError(res, 400, 'sheet_invalid', 'הקובץ אינו תקין');
    throw new SheetError('הקובץ אינו תקין');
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
    if (!job) // sendError(res, 400, 'job_missing', `המשימה ${label} אינה קיימת`);
      throw new SheetError(`המשימה ${label} אינה קיימת`);
    jobCols.push({ index, name: job ?? '' });
  }
  const imports: UserImportRow[] = [];
  const seen = new Set<string>();
  for (const row of rows.slice(1) as unknown[][]) {
    const name = cellText(row[nameCol]);
    if (name === '') continue;
    if (seen.has(name)) // sendError(res, 400, 'user_duplicate', `${name} מופיע יותר מפעם אחת`);
      throw new SheetError(`${name} מופיע יותר מפעם אחת`);
    seen.add(name);
    const rankText = cellText(row[rankCol]);
    let rank: string | null = null;
    if (rankText !== '') {
      rank = ranks.get(normalizeLabel(rankText)) ?? null;
      if (!rank) // sendError(res, 400, 'rank_invalid', `הדרגה של ${name} אינה קיימת`);
        throw new SheetError(`הדרגה של ${name} אינה קיימת`);
    }
    const qualifications = jobCols
      .filter((job) => markedJob(row[job.index]))
      .map((job) => job.name);
    imports.push({ name, rank, qualifications });
  }
  if (imports.length === 0) throw new SheetError('הקובץ אינו תקין');
  return imports;
}




export default router;
