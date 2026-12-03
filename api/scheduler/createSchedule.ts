import { scheduledDays, type DayStatus } from '../../shared/systemTypes.tsx';
import { Assignment, AssignmentSchema } from '../db/assignments.ts';
import { JobSchema } from '../db/jobs.ts';
import { MilitaryRank } from '../db/militaryRanks.ts';
import { syncAssignmentDone, loadPublishedSchedule } from '../db/publishedSchedule.ts';
import { TransitionHours } from '../db/transitionHours.ts';
import { User } from '../db/users.ts';
import { cachePublishedSchedule } from '../redis/schedule.ts';
import { Scheduler } from './scheduler.ts';
import type { ScheduleWindow, SchedulerAssignment, SchedulerInput } from './types.ts';

function dateKey(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function readDays(value: unknown): Record<string, DayStatus> {
  const source = value instanceof Map ? [...value.entries()] : Object.entries(value ?? {});
  const days: Record<string, DayStatus> = {};
  for (const [key, status] of source) {
    if (status === 'home' || status === 'miluim') days[String(key)] = status;
  }
  return days;
}

async function loadInput(): Promise<SchedulerInput> {
  const [users, jobs, ranks, windows, assignments] = await Promise.all([
    User.find().lean(),
    JobSchema.find().lean(),
    MilitaryRank.find().lean(),
    TransitionHours.find().limit(1).lean(),
    AssignmentSchema.find({ done: true }).lean(),
  ]);
  const saved = windows[0];
  const window: ScheduleWindow | null = saved
    ? {
      homeMaxWorkTime: saved.homeMaxWorkTime,
      miluimMinWorkTime: saved.miluimMinWorkTime,
      startDate: dateKey(saved.startDate),
      endDate: dateKey(saved.endDate),
    }
    : null;
  const doneAssignments: SchedulerAssignment[] = assignments.map((assignment) => {
    const record = new Assignment(assignment);
    return {
      memberId: record.memberId,
      jobId: record.jobId,
      day: record.day,
      slot: record.slot,
      done: true,
    };
  });
  return {
    users: users.map((user) => ({
      uId: user.u_id,
      mId: user.m_id,
      name: user.name,
      type: user.type,
      rank: user.rank,
      qualifications: user.qualifications ?? [],
      days: readDays(user.days),
      home: (user.home ?? []).map((stretch) => ({
        start: dateKey(stretch.start),
        end: dateKey(stretch.end),
      })),
    })),
    jobs: jobs.map((job) => ({
      id: String(job._id),
      name: job.name,
      days: scheduledDays(job as { startDate?: string, endDate?: string, weekdays?: number[], days?: string[] }),
      requiredMembers: job.requiredMembers,
      startHour: job.startHour,
      endHour: job.endHour,
      minRank: job.minRank,
      maxRank: job.maxRank,
      qualifications: job.qualifications,
      requireBreak: job.requireBreak !== false,
    })),
    ranks: ranks.map((rank) => ({
      name: rank.name,
      rankId: rank.rank_id,
    })),
    window,
    doneAssignments,
  };
}

// Runs the scheduler, keeps done assignments, and stores the new ones.
export async function createSchedule(): Promise<number> {
  await syncAssignmentDone();
  const created = Scheduler.create(await loadInput()).map((item) => new Assignment(item));
  await AssignmentSchema.deleteMany({ done: { $ne: true } });
  if (created.length > 0) await AssignmentSchema.insertMany(created.map((item) => item.toDocument()));
  await cachePublishedSchedule(await loadPublishedSchedule());
  return created.length;
}
