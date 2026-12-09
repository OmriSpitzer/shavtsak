import { Router, type Request, type Response } from 'express';
import { Assignments, type AssignmentDocument } from '../db/assignments.ts';
import { Jobs } from '../db/jobs.ts';
import { Missions, type MissionLean } from '../db/missions.ts';
import { Users } from '../db/users.ts';
import { MILISECNDS_IN_AN_HOUR, sendError } from '../globals.ts';
import { type ScheduleData, type ScheduleSlot } from '../../shared/systemTypes.tsx';

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
//                                               UTILITY FUNCTIONS
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

// Convert a day string to a date
const dayKeyToDate = (value: string | undefined): Date | null => {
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
const dateToDayKey = (value: Date): string => {
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}


function storedDay(assignment: { day?: string, timestamp: Date }): string {
  if (assignment.day && dayKeyToDate(assignment.day)) return assignment.day;
  const timestamp = assignment.timestamp instanceof Date ? assignment.timestamp : new Date(assignment.timestamp);
  return dateToDayKey(timestamp);
}

// Read the schedule
const readSchedule = async (): Promise<ScheduleData> => {
  // Get the users, missions and assignments
  const [users, missions, assignments] = await Promise.all([
    Users.find().lean(),
    Missions.find().lean(),
    Assignments.find().lean(),
  ]);

  // Create names and mission id maps
  const nameMap = new Map(users.map((user) => [user.u_id, user.name]));
  const missionMap = new Map(missions.map((mission) => [String(mission._id), mission]));

  // Create the slots
  const slots: ScheduleSlot[] = assignments.map((assignment) => {
    const mission = missionMap.get(assignment.jobId);

    // Get the day from the assignment
    const dateKey = dayKeyToDate(assignment.day) || dateToDayKey(assignment.timestamp);

    return {
      id: String(assignment._id),
      jobName: mission?.name ?? '',
      day: dateKey,
      startHour: mission?.startHour ?? '',
      endHour: mission?.endHour ?? '',
      jobId: assignment.jobId,
      memberId: assignment.memberId,
      memberName: nameMap.get(assignment.memberId) ?? null,
      done: assignment.done,
    };
  });

  // Sort the slots by day and start hour
  slots.sort((left, right) => (left.day instanceof Date ? left.day.getTime() : 0) - (right.day instanceof Date ? right.day.getTime() : 0) || left.startHour.localeCompare(right.startHour) || left.jobName.localeCompare(right.jobName, 'he'));

  return {
    slots,
    openings: [],
    impact: { jobCount: slots.length, mean: 0, weight: 0, gap: 0 },
  };
}


function travelStatus(value: string): PresenceStatus {
  if (value === 'miluim' || value === 'go' || value === 'return') return value;
  return 'home';
}

function clockHour(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value > 23) return 0;
  return value;
}

function dayStamp(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12, 0, 0, 0);
}

function shiftEnded(day: string, startHour: string, endHour: string): boolean {
  const range = new Opening('', '', day, 0, startHour, endHour, '', '', [], false, '').range();
  return range !== null && Date.now() >= range.end;
}

function toSchedulerUser(user: UserDocument): SchedulerUser {
  return {
    name: user.name,
    rank: user.rank,
    qualifications: user.qualifications ?? [],
    statusTimestamp: user.status_timestamp,
    status: user.status === 'miluim' ? 'miluim' : 'home',
    statusTomorrow: travelStatus(user.status_tomorrow),
    statusTomorrowHours: clockHour(user.status_tomorrow_hours),
    statusDayAfterTomorrow: travelStatus(user.status_day_after_tomorrow),
    statusDayAfterTomorrowHours: clockHour(user.status_day_after_tomorrow_hours),
  };
}

function toSchedulerJob(mission: MissionDocument & { _id: unknown }): SchedulerJob {
  return {
    id: String(mission._id),
    name: mission.name,
    fairnessJobId: mission.jobId,
    days: scheduledDays(mission),
    requiredMembers: mission.requiredMembers,
    startHour: mission.startHour,
    endHour: mission.endHour,
    minRank: mission.minRank,
    maxRank: mission.maxRank,
    qualifications: mission.qualifications ?? [],
    requireBreak: mission.requireBreak !== false,
  };
}

function existingSeats(assignments: (AssignmentDocument & { _id: unknown })[]): SchedulerAssignment[] {
  const groups = new Map<string, { jobId: string, day: string, rows: (AssignmentDocument & { _id: unknown })[] }>();
  for (const assignment of assignments) {
    const day = storedDay(assignment);
    const key = `${assignment.jobId}\0${day}`;
    const group = groups.get(key) ?? { jobId: assignment.jobId, day, rows: [] };
    group.rows.push(assignment);
    groups.set(key, group);
  }
  const seats: SchedulerAssignment[] = [];
  for (const group of groups.values()) {
    const rows = [...group.rows].sort((left, right) => String(left._id).localeCompare(String(right._id)));
    rows.forEach((assignment, slot) => {
      seats.push({
        memberId: assignment.memberId,
        jobId: group.jobId,
        day: group.day,
        slot,
        done: assignment.done,
      });
    });
  }
  return seats;
}

async function createSchedule(): Promise<{ assignmentCount: number, day: string | null }> {
  const [users, missions, ranks, assignments] = await Promise.all([
    Users.find().lean(),
    Missions.find().lean(),
    MilitaryRanks.find().lean(),
    Assignments.find().lean(),
  ]);
  const jobs = missions.map((mission) => toSchedulerJob(mission));
  const created = Scheduler.create({
    users: users.map((user) => toSchedulerUser(user)),
    jobs,
    ranks: ranks.map((rank) => ({ name: rank.name, rankId: rank.rank_id })),
    doneAssignments: existingSeats(assignments),
  });
  if (created.length === 0) return { assignmentCount: 0, day: null };
  const missionById = new Map(jobs.map((job) => [job.id, job]));
  await Assignments.insertMany(created.map((assignment) => {
    const mission = missionById.get(assignment.jobId);
    return {
      memberId: assignment.memberId,
      jobId: assignment.jobId,
      day: assignment.day,
      done: mission ? shiftEnded(assignment.day, mission.startHour, mission.endHour) : false,
      timestamp: dayStamp(assignment.day),
    };
  }));
  const day = created.map((assignment) => assignment.day).sort()[0] ?? null;
  return { assignmentCount: created.length, day };

// Convert a day and time to milliseconds
const dayTimeToMiliseconds = (date: string, time: string): number => {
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

// Check if a mission is scheduled for a given day
const isMissionScheduled = (mission: MissionLean, day: Date): boolean => {
  const key = dateToDayKey(day);
  if (key < mission.startDate || key > mission.endDate) return false;
  return mission.weekdays.some((w) => w === day.getDay());
};

// Assert that a seat is available for a member to be assigned to a mission
const assertSeat = async (
  mission: MissionLean, day: Date, memberId: string, skipId?: string
): Promise<{ success: boolean, error: string }> => {
  const user = await Users.findOne({ u_id: memberId }).lean();
  if (!user) return { success: false, error: 'user_missing' };

  // Check if the mission is scheduled for the day
  if (!isMissionScheduled(mission, day))
    return { success: false, error: 'המשימה לא רצה ביום זה' };

  // Get the assignments of mission, member and all missions
  const [onMission, memberAssignments, missions] = await Promise.all([
    Assignments.find({ jobId: String(mission._id) }).lean(),
    Assignments.find({ memberId }).lean(),
    Missions.find().lean(),
  ]);

  // Create a map of missions by id
  const missionById = new Map(missions.map((item) => [String(item._id), item]));

  // Get the seated assignments
  const seated = onMission.filter((item) => String(item._id) !== skipId && storedDay(item) === dateToDayKey(day));

  // Check if the member is already assigned to the mission
  if (seated.some((item) => item.memberId === memberId))
    return { success: false, error: 'already_assigned' };

  // Check if the mission is full
  if (!skipId && seated.length >= mission.requiredMembers)
    return { success: false, error: 'mission_full' };

  // Create the mission start and end times
  const missionStart = dayTimeToMiliseconds(dateToDayKey(day), mission.startHour);
  let missionEnd = dayTimeToMiliseconds(dateToDayKey(day), mission.endHour);
  if (missionEnd <= missionStart) missionEnd += 24 * MILISECNDS_IN_AN_HOUR;

  // Check overlap with other missions
  for (const assignment of memberAssignments) {
    if (String(assignment._id) === skipId) continue;

    // Get the other assignment
    const otherAssignment = missionById.get(assignment.jobId);
    if (!otherAssignment) continue;

    // Create the other assignment start and end times
    const start = dayTimeToMiliseconds(storedDay(assignment), otherAssignment.startHour);
    let end = dayTimeToMiliseconds(storedDay(assignment), otherAssignment.endHour);
    if (end <= start) end += 24 * MILISECNDS_IN_AN_HOUR;

    if (missionStart < end && start < missionEnd) {
      return { success: false, error: 'overlap' };
    }
  }

  return { success: true, error: '' };
}

// Router for the schedule routes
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
  try {
    res.json(await createSchedule());
  } catch (error) {
    if (isDuplicate(error)) {
      sendError(res, 409, 'already_assigned', 'המשתמש כבר משובץ למשימה זו');
      return;
    }
    fail(res, error, 'יצירת השיבוץ נכשלה');
  }
});


// Delete the schedule (deletes tomorrow and the two days after it)

router.delete('/', async (_req: Request, res: Response) => {
  // Get the next 3 days
  const days = [1, 2, 3].map((offset) => {
    const now = new Date();
    const date = new Date(now.getTime() + offset * 24 * MILISECNDS_IN_AN_HOUR);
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

// Create a new schedule
router.post('/', async (_req: Request, res: Response) => {
  // TODO: Create a new schedule
  sendError(res, 501, 'not_implemented', 'יצירת השיבוץ עדיין לא זמינה');
});

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
//                                           ASSIGNMENTS ROUTES
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

// Get the fairness table
router.get('/fairness', async (_req: Request, res: Response) => {
  try {
    // Get the users, jobs and assignments (fairness counts)
    const [users, jobs, counts] = await Promise.all([
      Users.find().select({ u_id: 1, name: 1 }).lean(),
      Jobs.find().select({ name: 1 }).lean(),
      Assignments.fairnessCounts(),
    ]);

    // Create the columns
    const columns = jobs
      .map((job) => ({ id: String(job._id), name: job.name }))
      .sort((left, right) => left.name.localeCompare(right.name, 'he') || left.id.localeCompare(right.id));

    // Create the count by map
    const countBy = new Map(
      counts.map((item) => [`${item.memberId}\0${item.jobId}`, item.count]),
    );

    // Create the rows
    const rows = users
      .map((user) => ({
        name: user.name,
        counts: columns.map((job) => countBy.get(`${user.u_id}\0${job.id}`) ?? 0),
      }))
      .sort((left, right) => left.name.localeCompare(right.name, 'he') || left.uId.localeCompare(right.uId));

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

    // Get the mission
    const mission = await Missions.findById(missionId).lean();
    if (!mission) return sendError(res, 404, 'mission_missing', 'המשימה לא נמצאה');

    // Assert the seat
    const { success, error } = await assertSeat(mission, day, memberId);
    if (!success) return sendError(res, 409, "seat_unavailable", error);

    const now = new Date();
    // Create the assignment
    await Assignments.create({
      memberId,
      jobId: String(mission._id),
      day: dayKey,
      done: now.getTime() > dayTimeToMiliseconds(dayKey, mission.startHour + ":" + mission.endHour),
      timestamp: dateToDayKey(now),
    });

    // Return the schedule
    const schedule = await readSchedule();

    res.status(201).json(schedule);
  } catch (error) {
    sendError(res, 409, 'assignment_failed', 'הוספת השיבוץ נכשלה');
    return;
  }
});

// Update an assignment
router.patch('/assignment/:id', async (req: Request, res: Response) => {
  try {
    const assignmentId = String(req.params.id || '').trim();
    const memberId = String(req.body.memberId || '').trim();

    // Validate the parameters
    if (!assignmentId.match(/^[a-fA-F0-9]{24}$/)) return sendError(res, 404, 'assignment_missing', 'השיבוץ לא נמצא');
    if (!memberId) return sendError(res, 400, 'user_missing', 'המשתמש לא נמצא');

    // Get the assignment
    const assignment = await Assignments.findById(assignmentId).lean();
    if (!assignment) return sendError(res, 404, 'assignment_missing', 'השיבוץ לא נמצא');

    // Get the mission
    const mission = await Missions.findById(assignment.jobId).lean();
    if (!mission) return sendError(res, 404, 'mission_missing', 'המשימה לא נמצאה');

    // Get the day of the assignment
    const dayKey = storedDay(assignment);
    const day = dayKeyToDate(dayKey);
    if (!day) return sendError(res, 400, 'bad_day', 'היום אינו תקין');

    // Check if the seat is available
    const { success, error } = await assertSeat(mission, day, memberId, String(assignment._id));
    if (!success) return sendError(res, 409, "seat_unavailable", error);

    const now = new Date();
    const startMs = dayTimeToMiliseconds(dayKey, mission.startHour);
    let endMs = dayTimeToMiliseconds(dayKey, mission.endHour);
    if (endMs <= startMs) endMs += 24 * MILISECNDS_IN_AN_HOUR;

    // Update the assignment
    await Assignments.findByIdAndUpdate(assignmentId, {
      memberId,
      day: dayKey,
      done: now.getTime() >= endMs,
      timestamp: dateToDayKey(now),
    });

    // Return the schedule
    const schedule = await readSchedule();

    res.json(schedule);
  } catch (error) {
    console.error(error);
    sendError(res, 409, 'assignment_failed', 'שינוי השיבוץ נכשל');
    return;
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

export default router;