import { Router, type Request, type Response } from 'express';
import {
  RANKS,
  canAssignType,
  canManageUser,
  type ManagedAssignment,
  type DayCounts,
  type ManagedUser,
  type Rank,
  type UserData,
  type UserImportResult,
  type UserType,
  type UserUpdate,
} from '../../shared/systemTypes.tsx';
import { ActionLog } from '../db/actionLog.ts';
import { Assignment } from '../db/assignments.ts';
import { Job } from '../db/jobs.ts';
import { loadPublishedSchedule } from '../db/publishedSchedule.ts';
import { Qualification } from '../db/qualifications.ts';
import { User } from '../db/users.ts';
import { parseUserSheet, type ImportedUser } from '../excel/userSheet.ts';
import { sendError } from '../globals.ts';
import { cachePublishedSchedule, clearPublishedSchedule } from '../redis/schedule.ts';
import { acceptsAuthentication, closeSession, getSession, openSession, syncSessionUser } from '../redis/session.ts';

function isUserType(value: number): value is UserType {
  return value === 1 || value === 2 || value === 3;
}

function isRank(value: unknown): value is Rank {
  return typeof value === 'string' && (RANKS as readonly string[]).includes(value);
}

function routeId(value: string | string[] | undefined): string {
  const id = Array.isArray(value) ? value[0] : value;
  return typeof id === 'string' ? id.trim() : '';
}

function headerValue(req: Request, name: string): string {
  const value = req.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

type StoredUser = {
  name: string
  u_id: string
  m_id: string
  type: number
  rank?: string | null
  qualifications?: string[]
  days?: Record<string, string> | Map<string, string>
};

function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

// A defined day counts only after it starts. Today counts by the time already passed.
function elapsedDay(day: string, now: Date): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 0;
  const today = dateKey(now);
  if (day < today) return 1;
  if (day > today) return 0;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return (now.getTime() - start) / (24 * 60 * 60 * 1000);
}

function dayCounts(days: StoredUser['days'], now = new Date()): DayCounts {
  const entries = days instanceof Map ? [...days.entries()] : days ? Object.entries(days) : [];
  let unitDays = 0;
  let homeDays = 0;
  for (const [day, status] of entries) {
    const amount = elapsedDay(String(day), now);
    if (status === 'miluim') unitDays += amount;
    if (status === 'home') homeDays += amount;
  }
  return { unitDays, homeDays };
}

function asStoredUser(value: StoredUser | null): (StoredUser & { type: UserType, rank: Rank | null }) | null {
  if (!value || !isUserType(value.type)) return null;
  const rank = value.rank == null || value.rank === '' ? null : value.rank;
  if (rank !== null && !isRank(rank)) return null;
  return { ...value, type: value.type, rank };
}

async function requireActor(req: Request, res: Response) {
  const uId = headerValue(req, 'x-user-id');
  const authenticationId = headerValue(req, 'x-authentication-id');
  if (!uId || !authenticationId) {
    sendError(res, 401, 'missing_authentication', 'נדרשת כניסה מחדש');
    return null;
  }
  const session = await getSession(uId);
  if (!session || !acceptsAuthentication(session, authenticationId)) {
    sendError(res, 401, 'invalid_authentication', 'נדרשת כניסה מחדש');
    return null;
  }
  const stored = asStoredUser(await User.findOne({ u_id: session.uId }).lean<StoredUser | null>());
  if (!stored) {
    sendError(res, 401, 'invalid_authentication', 'נדרשת כניסה מחדש');
    return null;
  }
  return { stored, authenticationId };
}

function parseUpdate(body: unknown): UserUpdate | null {
  if (!body || typeof body !== 'object') return null;
  const data = body as UserUpdate;
  if (typeof data.name !== 'string' || data.name.trim() === '') return null;
  if (data.rank !== null && !isRank(data.rank)) return null;
  if (!Array.isArray(data.qualifications) || data.qualifications.some((item) => typeof item !== 'string')) return null;
  if (!isUserType(data.type)) return null;
  return {
    name: data.name.trim(),
    type: data.type,
    rank: data.rank,
    qualifications: data.qualifications.map((item) => item.trim()).filter((item) => item !== ''),
  };
}

async function managedUsers(): Promise<ManagedUser[]> {
  const [users, assignments, jobs] = await Promise.all([
    User.find().lean<StoredUser[]>(),
    Assignment.find().lean(),
    Job.find().lean(),
  ]);
  const rows = users.flatMap((user) => {
    const stored = asStoredUser(user);
    if (!stored) return [];
    const slots: ManagedAssignment[] = assignments
      .filter((assignment) => assignment.memberId === stored.u_id)
      .map((assignment) => {
        const job = jobs.find((item) => String(item._id) === assignment.jobId);
        return {
          jobName: job?.name ?? '',
          day: assignment.day,
          startHour: job?.startHour ?? '',
          endHour: job?.endHour ?? '',
          done: assignment.done === true,
        };
      })
      .sort((left, right) => left.day.localeCompare(right.day) || left.startHour.localeCompare(right.startHour));
    return [{
      name: stored.name,
      uId: stored.u_id,
      mId: stored.m_id,
      type: stored.type,
      rank: stored.rank,
      qualifications: stored.qualifications ?? [],
      ...dayCounts(stored.days),
      assignments: slots,
    }];
  });
  return rows.sort((left, right) => left.name.localeCompare(right.name, 'he'));
}

async function refreshPublishedSchedule(): Promise<void> {
  try {
    await cachePublishedSchedule(await loadPublishedSchedule());
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    await clearPublishedSchedule().catch(() => undefined);
  }
}

async function logUserAction(
  authenticationId: string,
  applied: boolean,
  detail: unknown,
): Promise<void> {
  await ActionLog.create({
    at: new Date(),
    authenticationId,
    kind: 'users',
    applied,
    detail,
  });
}

type RosterUser = {
  name: string
  u_id: string
  m_id: string
  type: UserType
  rank: Rank | null
};

type ImportedWrite = {
  name: string
  uId: string
  mId: string
  rank: Rank | null
  qualifications: string[]
  previousUId: string
  previousMId: string
  type: UserType
};

async function refuseImport(authenticationId: string, status: 400 | 403, message: string, res: Response): Promise<void> {
  await ActionLog.create({
    at: new Date(),
    authenticationId,
    kind: 'excelImport',
    applied: false,
    detail: { error: message },
  });
  sendError(res, status, status === 403 ? 'forbidden' : 'invalid_excel', message);
}

const router = Router();

router.post('/login', async (req, res) => {
  const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
  if (!id) {
    sendError(res, 400, 'missing_id', 'מספר זהות או מספר אישי לא תקין');
    return;
  }

  const stored = asStoredUser(await User.findOne({ $or: [{ u_id: id }, { m_id: id }] }).lean<StoredUser | null>());
  if (!stored) {
    sendError(res, 400, 'unknown_id', 'מספר זהות או מספר אישי לא תקין');
    return;
  }
  const session = await openSession({
    name: stored.name,
    type: stored.type,
    uId: stored.u_id,
    mId: stored.m_id,
  });
  const user: UserData = {
    name: session.name,
    type: session.type,
    uId: session.uId,
    mId: session.mId,
    authenticationId: session.currentAuthenticationId,
  };
  res.json(user);
});

router.post('/logout', async (req, res) => {
  const uId = typeof req.body?.uId === 'string' ? req.body.uId.trim() : '';
  const mId = typeof req.body?.mId === 'string' ? req.body.mId.trim() : '';
  await closeSession(uId, mId);
  res.status(204).send();
});

router.get('/me', async (req, res) => {
  const actor = await requireActor(req, res);
  if (!actor) return;
  res.json(dayCounts(actor.stored.days));
});

router.get('/', async (req, res) => {
  const actor = await requireActor(req, res);
  if (!actor) return;
  if (actor.stored.type === 1) {
    sendError(res, 403, 'forbidden', 'אין הרשאה לצפות במשתמשים');
    return;
  }
  res.json(await managedUsers());
});

router.post('/import', async (req, res) => {
  const actor = await requireActor(req, res);
  if (!actor) return;
  if (actor.stored.type === 1) {
    sendError(res, 403, 'forbidden', 'אין הרשאה לייבא משתמשים');
    return;
  }
  const known = await Qualification.find().lean<{ name: string, english: string }[]>();
  const parsed = parseUserSheet(req.body?.rows, known);
  if ('error' in parsed) {
    await ActionLog.create({
      at: new Date(),
      authenticationId: actor.authenticationId,
      kind: 'excelImport',
      applied: false,
      detail: { error: parsed.error },
    });
    sendError(res, 400, 'invalid_excel', parsed.error);
    return;
  }
  const stored = await User.find().lean<StoredUser[]>();
  const people = stored.flatMap((user) => {
    const row = asStoredUser(user);
    return row ? [row] : [];
  });
  const byU = new Map<string, RosterUser>(people.map((user) => [user.u_id, user]));
  const byM = new Map<string, RosterUser>(people.map((user) => [user.m_id, user]));
  const creates: ImportedUser[] = [];
  const updates: ImportedWrite[] = [];
  for (const row of parsed.users) {
    const byUser = byU.get(row.uId);
    const byMember = byM.get(row.mId);
    if (byUser && byMember && byUser.u_id !== byMember.u_id) {
      await refuseImport(actor.authenticationId, 400, `שורה ${row.row}: מספר זהות ומספר אישי שייכים למשתמשים שונים`, res);
      return;
    }
    const target = byUser ?? byMember ?? null;
    if (target && !canManageUser(actor.stored.type, target.type)) {
      await refuseImport(actor.authenticationId, 403, `שורה ${row.row}: אין הרשאה לעדכן משתמש זה`, res);
      return;
    }
    if (target) {
      byU.delete(target.u_id);
      byM.delete(target.m_id);
      updates.push({
        name: row.name,
        uId: row.uId,
        mId: row.mId,
        rank: row.rank,
        qualifications: row.qualifications,
        previousUId: target.u_id,
        previousMId: target.m_id,
        type: target.type,
      });
    } else {
      creates.push(row);
    }
    const next: RosterUser = {
      name: row.name,
      u_id: row.uId,
      m_id: row.mId,
      type: target?.type ?? 1,
      rank: row.rank,
    };
    byU.set(row.uId, next);
    byM.set(row.mId, next);
  }
  if (creates.length > 0) {
    await User.insertMany(creates.map((row) => ({
      name: row.name,
      u_id: row.uId,
      m_id: row.mId,
      type: 1,
      rank: row.rank,
      qualifications: row.qualifications,
    })));
  }
  for (const row of updates) {
    await User.updateOne({ u_id: row.previousUId }, {
      $set: {
        name: row.name,
        u_id: row.uId,
        m_id: row.mId,
        rank: row.rank,
        qualifications: row.qualifications,
      },
    });
    if (row.previousUId !== row.uId) {
      await Assignment.updateMany({ memberId: row.previousUId }, { $set: { memberId: row.uId } });
      await closeSession(row.previousUId, row.previousMId);
    } else {
      await syncSessionUser({ name: row.name, type: row.type, uId: row.uId, mId: row.mId });
    }
  }
  await refreshPublishedSchedule();
  const result: UserImportResult = { created: creates.length, updated: updates.length };
  await ActionLog.create({
    at: new Date(),
    authenticationId: actor.authenticationId,
    kind: 'excelImport',
    applied: true,
    detail: result,
  });
  res.json(result);
});

router.put('/:uId', async (req, res) => {
  const actor = await requireActor(req, res);
  if (!actor) return;
  const uId = routeId(req.params.uId);
  const target = asStoredUser(await User.findOne({ u_id: uId }).lean<StoredUser | null>());
  if (!target) {
    sendError(res, 404, 'unknown_user', 'המשתמש לא נמצא');
    return;
  }
  const update = parseUpdate(req.body);
  if (!update) {
    sendError(res, 400, 'invalid_user', 'הפרטים שנשלחו אינם תקינים');
    return;
  }
  if (!canManageUser(actor.stored.type, target.type) || !canAssignType(actor.stored.type, update.type)) {
    await logUserAction(actor.authenticationId, false, { action: 'update', uId: target.u_id });
    sendError(res, 403, 'forbidden', 'אין הרשאה לעדכן או למחוק משתמש זה');
    return;
  }
  await User.updateOne({ u_id: target.u_id }, {
    $set: {
      name: update.name,
      type: update.type,
      rank: update.rank,
      qualifications: update.qualifications,
    },
  });
  await syncSessionUser({
    name: update.name,
    type: update.type,
    uId: target.u_id,
    mId: target.m_id,
  });
  await refreshPublishedSchedule();
  await logUserAction(actor.authenticationId, true, {
    action: 'update',
    uId: target.u_id,
    name: update.name,
    type: update.type,
  });
  res.status(204).send();
});

router.delete('/:uId', async (req, res) => {
  const actor = await requireActor(req, res);
  if (!actor) return;
  const uId = routeId(req.params.uId);
  const target = asStoredUser(await User.findOne({ u_id: uId }).lean<StoredUser | null>());
  if (!target) {
    sendError(res, 404, 'unknown_user', 'המשתמש לא נמצא');
    return;
  }
  if (!canManageUser(actor.stored.type, target.type) || actor.stored.u_id === target.u_id) {
    await logUserAction(actor.authenticationId, false, { action: 'delete', uId: target.u_id });
    sendError(res, 403, 'forbidden', actor.stored.u_id === target.u_id
      ? 'אי אפשר למחוק את המשתמש המחובר'
      : 'אין הרשאה לעדכן או למחוק משתמש זה');
    return;
  }
  await User.deleteOne({ u_id: target.u_id });
  await Assignment.deleteMany({ memberId: target.u_id });
  await closeSession(target.u_id, target.m_id);
  await refreshPublishedSchedule();
  await logUserAction(actor.authenticationId, true, { action: 'delete', uId: target.u_id });
  res.status(204).send();
});

export default router;
