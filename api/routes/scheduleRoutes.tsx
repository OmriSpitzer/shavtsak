import { Router, type Request, type Response } from 'express';
import { Assignments, type AssignmentDocument } from '../db/assignments.ts';
import { Jobs } from '../db/jobs.ts';
import { memberCounts, Missions, type MissionLean } from '../db/missions.ts';
import { dayTimeToMiliseconds, MILLISECONDS_IN_AN_HOUR, sendError } from '../globals.ts';
import { AssignmentEditError, AssignmentManager } from '../scheduler/assigmentManager.ts';
import { AVAILABLE_DISTANCE } from '../scheduler/constants.tsx';
import { Member } from '../scheduler/member.ts';
import { MilitaryRanks } from '../db/militaryRanks.ts';
import { Scheduler } from '../scheduler/scheduler.ts';
import type { SchedulerAssignment, SchedulerJob, SchedulerUser } from '../scheduler/types.ts';
import { RANKS, scheduledDays, type ScheduleData, type ScheduleSlot } from '../../shared/systemTypes.tsx';
import { Users, type UserDocument } from '../db/users.ts';
import { dayKeyToDate, dateToDayKey } from '../globals.ts';

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
//                                               UTILITY FUNCTIONS
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

// ------------------------------------------------------------
function storedDay(assignment: { day?: string, timestamp: Date }): string {
  if (assignment.day && dayKeyToDate(assignment.day)) return assignment.day;
  const timestamp = assignment.timestamp instanceof Date ? assignment.timestamp : new Date(assignment.timestamp);
  return dateToDayKey(timestamp);
}
// ------------------------------------------------------------

// Read the schedule
const readSchedule = async (): Promise<ScheduleData> => {
  // Get the users, missions and assignments
  const [users, missions, assignments] = await Promise.all([
    Users.find().lean(),
    Missions.find().lean(),
    Assignments.find().lean(),
  ]);

  // Create names and mission id maps. Assignments store the person's name in memberId.
  const nameMap = new Map(users.map((user) => [user.name, user.name]));
  const missionMap = new Map(missions.map((mission) => [String(mission._id), mission]));

  // Create the slots
  const slots: ScheduleSlot[] = assignments.map((assignment) => {
    const mission = missionMap.get(assignment.jobId);

    return {
      id: String(assignment._id),
      jobName: mission?.name ?? '',
      day: storedDay(assignment),
      startHour: assignment.startHour || mission?.startHour || '',
      endHour: assignment.endHour || mission?.endHour || '',
      jobId: assignment.jobId,
      memberId: assignment.memberId,
      memberName: nameMap.get(assignment.memberId) ?? assignment.memberId ?? null,
      done: assignment.done,
    };
  });

  // Sort the slots by day and start hour
  slots.sort((left, right) => String(left.day).localeCompare(String(right.day)) || left.startHour.localeCompare(right.startHour) || left.jobName.localeCompare(right.jobName, 'he'));

  return {
    slots,
    openings: [],
    impact: { jobCount: slots.length, mean: 0, weight: 0, gap: 0 },
  };
}

// Convert a user to a scheduler user
const toSchedulerUser = (user: UserDocument): SchedulerUser => {
  return {
    name: user.name,
    rank: user.rank,
    qualifications: user.qualifications ?? [],
    statusTimestamp: user.status_timestamp,
    status: user.status === 'miluim' || user.status === 'go' || user.status === 'return' ? user.status : 'home',
    statusHours: user.status_hours ?? 0,
    statusTomorrow: user.status_tomorrow === 'miluim' || user.status_tomorrow === 'go' || user.status_tomorrow === 'return' ? user.status_tomorrow : 'home',
    statusTomorrowHours: user.status_tomorrow_hours,
    statusDayAfterTomorrow: user.status_day_after_tomorrow === 'miluim' || user.status_day_after_tomorrow === 'go' || user.status_day_after_tomorrow === 'return' ? user.status_day_after_tomorrow : 'home',
    statusDayAfterTomorrowHours: user.status_day_after_tomorrow_hours,
  };
}

// Convert a mission to a scheduler job
const toSchedulerJob = (mission: MissionLean): SchedulerJob => {
  return {
    id: String(mission._id),
    name: mission.name,
    fairnessJobId: mission.jobId,
    days: scheduledDays(mission),
    minMembers: memberCounts(mission)?.minMembers ?? 1,
    startHour: mission.startHour,
    endHour: mission.endHour,
    minRank: mission.minRank,
    maxRank: mission.maxRank,
    qualifications: mission.qualifications ?? [],
    requireBreak: mission.requireBreak !== false,
    preferLastPatrol: mission.preferLastPatrol === true,
  };
}

// Get the already done assignments
const getDoneAssignments = (assignments: AssignmentDocument[]): SchedulerAssignment[] => {
  const groups = new Map<string, { jobId: string, day: string, rows: AssignmentDocument[] }>();

  // Group the assignments by jobId and day
  for (const assignment of assignments) {
    const day = storedDay(assignment);
    const key = `${assignment.jobId}\0${day}`;
    const group = groups.get(key) ?? { jobId: assignment.jobId, day, rows: [] };

    // Add the assignment to the group
    group.rows.push(assignment);
    groups.set(key, group);
  }

  // Create the done assignments
  const seats: SchedulerAssignment[] = [];
  for (const group of groups.values()) {
    const rows = [...group.rows].sort((left, right) => String(left.memberId).localeCompare(String(right.memberId)));

    // Create the done assignments
    rows.forEach((assignment, slot) => {
      seats.push({
        memberId: assignment.memberId,
        jobId: group.jobId,
        day: group.day,
        slot,
        done: assignment.done,
        startHour: assignment.startHour,
        endHour: assignment.endHour,
      });
    });
  }

  return seats;
}

// Send an assignment edit failure, or the route fallback
const sendAssignmentError = (res: Response, error: unknown, fallback: string): void => {
  if (error instanceof AssignmentEditError) {
    sendError(res, error.status, error.code, error.message);
    return;
  }
  sendError(res, 409, 'assignment_failed', fallback);
}

// Schedule router
const router = Router();

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
//                                               SCHEDULE ROUTES
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

// Get the schedule
router.get('/', async (_req: Request, res: Response) => {
  try {
    res.json(await readSchedule());
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'schedule_failed', 'טעינת השיבוץ נכשלה');
  }
});

// Create a schedule
router.post('/', async (_req: Request, res: Response) => {
  // Get the users, missions, ranks and assignments
  const [users, missions, ranks, assignments] = await Promise.all([
    Users.find().lean(),
    Missions.find().lean(),
    MilitaryRanks.find().lean(),
    Assignments.find().lean(),
  ]);

  try {
    // Create the jobs
    const jobs = missions.map((mission) => toSchedulerJob(mission));
    const doneAssignments = getDoneAssignments(assignments);

    // Use the scheduler to create the schedule
    const created = Scheduler.create({
      users: users.map((user) => toSchedulerUser(user)),
      jobs,
      ranks: ranks.map((rank) => ({ name: rank.name, rankId: rank.rank_id })),
      doneAssignments,
    });

    // If no assignments were created, return an error
    if (created.length === 0) return { assignmentCount: 0, day: null };

    // Create the assignments
    const missionById = new Map(jobs.map((job) => [job.id, job]));
    await Assignments.insertMany(created.map((assignment) => {
      // Get the mission and the end time
      const mission = missionById.get(assignment.jobId);
      const endMs = dayTimeToMiliseconds(assignment.day, mission?.endHour ?? '');

      const now = new Date();
      return {
        memberId: assignment.memberId,
        jobId: assignment.jobId,
        day: assignment.day,
        done: now.getTime() >= endMs,
        timestamp: dateToDayKey(now),
      };
    }));

    // Get the first day of the schedule
    const day = created.map((assignment) => assignment.day).sort()[0] ?? null;

    res.status(201).json({ assignmentCount: created.length, day });
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'schedule_failed', 'יצירת השיבוץ נכשלה');
  }
});

// Delete the schedule (deletes tomorrow and the two days after it)
router.delete('/', async (_req: Request, res: Response) => {
  // Get the next 3 days
  const days = [1, 2, 3].map((offset) => {
    const now = new Date();
    const date = new Date(now.getTime() + offset * 24 * MILLISECONDS_IN_AN_HOUR);
    return dateToDayKey(date);
  });

  // Get the from and until dates
  const from = dayKeyToDate(days[0]);
  const until = dayKeyToDate(days[days.length - 1]);

  try {
    await Assignments.deleteMany({
      $or: [
        { day: { $in: days } },
        {
          timestamp: { $gte: from, $lt: until },
          $or: [{ day: { $exists: false } }, { day: null }, { day: '' }],
        },
      ],
    });

    const schedule = await readSchedule();
    res.status(200).json(schedule);
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'schedule_failed', 'מחיקת השיבוץ נכשלה');
  }
});

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
//                                           ASSIGNMENTS ROUTES
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// Get the available members (present and free around now ± AVAILABLE_DISTANCE)
router.get('/available', async (_req: Request, res: Response) => {
  try {
    const [users, missions, assignments] = await Promise.all([
      Users.find().lean(),
      Missions.find().lean(),
      Assignments.find().lean(),
    ]);

    const nowMs = Date.now();
    const window = { start: nowMs - AVAILABLE_DISTANCE, end: nowMs + AVAILABLE_DISTANCE };
    const missionById = new Map(missions.map((mission) => [String(mission._id), mission]));

    // Members with an assignment overlapping the window
    const busy = new Set<string>();
    for (const assignment of assignments) {
      if (!assignment.memberId) continue;
      const mission = missionById.get(assignment.jobId);
      if (!mission) continue;

      const day = storedDay(assignment);
      const startMs = dayTimeToMiliseconds(day, assignment.startHour || mission.startHour);
      let endMs = dayTimeToMiliseconds(day, assignment.endHour || mission.endHour);
      if (endMs <= startMs) endMs += 24 * MILLISECONDS_IN_AN_HOUR;

      if (startMs < window.end && endMs > window.start) busy.add(assignment.memberId);
    }

    // Present right now and not busy in the ±DISTANCE window
    const availableMembers = users
      .flatMap((user) => {
        if (busy.has(user.name)) return [];
        const rank = RANKS.find((name) => name === user.rank);
        if (!rank) return [];
        try {
          const schedulerUser = toSchedulerUser(user);
          if (!new Member({ ...schedulerUser, rank }, 0).covers({ start: nowMs, end: nowMs + 1 })) return [];
        } catch {
          return [];
        }
        return [{ name: user.name, rank }];
      })
      .sort((left, right) => left.name.localeCompare(right.name, 'he'));

    res.json(availableMembers);
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'available_failed', 'שגיאה בטעינת המשתמשים הפנויים');
  }
});
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -


// Get the fairness table
router.get('/fairness', async (_req: Request, res: Response) => {
  try {
    // Get the users, jobs and assignments (fairness counts)
    const [users, jobs, counts] = await Promise.all([
      Users.find().select({ name: 1 }).lean(),
      Jobs.find().select({ name: 1 }).lean(),
      Assignments.fairnessCounts(),
    ]);

    // Create the columns
    const columns = jobs
      .map((job) => ({ id: String(job._id), name: job.name }))
      .sort((left, right) => left.name.localeCompare(right.name, 'he') || left.id.localeCompare(right.id));

    // Create the count by map
    const countBy = new Map(
      counts.map((item) => [`${item.memberId}\0${String(item.jobId)}`, item.count]),
    );

    // Create the rows. Assignments store the person's name in memberId.
    const rows = users
      .map((user) => ({
        name: user.name,
        counts: columns.map((job) => countBy.get(`${user.name}\0${job.id}`) ?? 0),
      }))
      .sort((left, right) => left.name.localeCompare(right.name, 'he'));

    res.json({ jobs: columns, rows });
  } catch (error) {
    console.error(error);
    sendError(res, 500, 'fairness_failed', 'טעינת טבלת הצדק נכשלה');
  }
});

// Create a new assignment
router.post('/assignment/:id', async (req: Request, res: Response) => {
  try {
    // Get all parameters from the request
    const missionId = String(req.params.id || '').trim();
    const dayKey = String(req.body.day || '').trim();
    const day = dayKeyToDate(dayKey);
    const memberId = String(req.body.memberId || '').trim();

    // Validate the parameters
    if (!missionId.match(/^[a-fA-F0-9]{24}$/)) return sendError(res, 404, 'mission_missing', 'המשימה לא נמצאה');
    if (!day) return sendError(res, 400, 'bad_day', 'היום אינו תקין');
    if (!memberId) return sendError(res, 400, 'user_missing', 'המשתמש לא נמצא');

    // Create the assignment
    await AssignmentManager.insert({ jobId: missionId, day: dayKey, memberId });

    // Return the schedule
    const schedule = await readSchedule();

    res.status(201).json(schedule);
  } catch (error) {
    sendAssignmentError(res, error, 'הוספת השיבוץ נכשלה');
  }
});

// Update an assignment
router.patch('/assignment/:id', async (req: Request, res: Response) => {
  try {
    const assignmentId = String(req.params.id || '').trim();
    const memberId = String(req.body.memberId || '').trim();
    const startHour = String(req.body.startHour || '').trim();
    const endHour = String(req.body.endHour || '').trim();

    // Validate the parameters
    if (!assignmentId.match(/^[a-fA-F0-9]{24}$/)) return sendError(res, 404, 'assignment_missing', 'השיבוץ לא נמצא');
    if (!memberId && !startHour && !endHour) return sendError(res, 400, 'user_missing', 'המשתמש לא נמצא');

    if (memberId) await AssignmentManager.change(assignmentId, memberId);
    if (startHour || endHour) await AssignmentManager.retime(assignmentId, startHour, endHour);

    // Return the schedule
    const schedule = await readSchedule();

    res.json(schedule);
  } catch (error) {
    console.error(error);
    sendAssignmentError(res, error, 'שינוי השיבוץ נכשל');
  }
});

// Delete an assignment
router.delete('/assignment/:id', async (req: Request, res: Response) => {
  try {
    const assignmentId = String(req.params.id || '').trim();

    // Validate the parameters
    if (!assignmentId.match(/^[a-fA-F0-9]{24}$/)) return sendError(res, 404, 'assignment_missing', 'השיבוץ לא נמצא');

    // Get the assignment
    const assignment = await Assignments.findById(assignmentId).lean();
    if (!assignment) return sendError(res, 404, 'assignment_missing', 'השיבוץ לא נמצא');

    // Delete the assignment
    await Assignments.findByIdAndDelete(assignmentId);

    // Return the schedule
    const schedule = await readSchedule();
    res.json(schedule);
  } catch (error) {
    console.error(error);
    sendError(res, 409, 'assignment_failed', 'מחיקת השיבוץ נכשלה');
    return;
  }
});











// Names that add or change would reject for the chosen seat
router.get('/eligibility', async (req: Request, res: Response) => {
  try {
    const assignmentId = String(req.query.assignmentId || '').trim();
    const jobId = String(req.query.jobId || '').trim();
    const day = String(req.query.day || '').trim();
    const roster = String(req.query.roster || '') === '1';

    // Validate the parameters
    if (assignmentId && !assignmentId.match(/^[a-fA-F0-9]{24}$/))
      return sendError(res, 404, 'assignment_missing', 'השיבוץ לא נמצא');
    if (!assignmentId && !jobId.match(/^[a-fA-F0-9]{24}$/))
      return sendError(res, 404, 'mission_missing', 'המשימה לא נמצאה');

    // Get the blocked names
    const blocked = await AssignmentManager.blockedNames({ jobId, day, assignmentId: assignmentId || null, roster });

    res.json({ blocked });
  } catch (error) {
    sendAssignmentError(res, error, 'בדיקת השיבוץ נכשלה');
  }
});

export default router;