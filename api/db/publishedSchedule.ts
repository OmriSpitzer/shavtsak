import { scheduledDays, type ScheduleData, type ScheduleOpening, type ScheduleSlot } from '../../shared/systemTypes.tsx';
import { Assignment, assignmentIsDone } from './assignments.ts';
import { Job } from './jobs.ts';
import { User } from './users.ts';

export function applyAssignmentDone(schedule: ScheduleData, now = new Date()): ScheduleData {
  return {
    ...schedule,
    slots: schedule.slots.map((slot) => ({
      ...slot,
      done: assignmentIsDone(slot.memberName ?? '', slot.day, slot.startHour, slot.endHour, now),
    })),
  };
}

export async function syncAssignmentDone(now = new Date()): Promise<void> {
  const [assignments, jobs] = await Promise.all([
    Assignment.find().lean(),
    Job.find().lean(),
  ]);
  const writes = assignments.flatMap((assignment) => {
    const job = jobs.find((item) => String(item._id) === assignment.jobId);
    const done = assignmentIsDone(
      assignment.memberId,
      assignment.day,
      job?.startHour ?? '',
      job?.endHour ?? '',
      now,
    );
    if (assignment.done === done) return [];
    return [{
      updateOne: {
        filter: { _id: assignment._id },
        update: { $set: { done } },
      },
    }];
  });
  if (writes.length > 0) await Assignment.bulkWrite(writes);
}

export async function loadPublishedSchedule(): Promise<ScheduleData> {
  await syncAssignmentDone();
  const [assignments, jobs, users] = await Promise.all([
    Assignment.find().lean(),
    Job.find().lean(),
    User.find().lean(),
  ]);

  const slots = assignments.map((assignment) => {
    const job = jobs.find((item) => String(item._id) === assignment.jobId);
    const member = users.find((item) => item.u_id === assignment.memberId);
    return {
      id: String(assignment._id),
      jobName: job?.name ?? '',
      day: assignment.day,
      startHour: job?.startHour ?? '',
      endHour: job?.endHour ?? '',
      jobId: assignment.jobId,
      memberId: assignment.memberId,
      memberName: member?.name ?? null,
      weight: assignment.eligibilitySnapshot?.weight ?? 1,
      done: assignment.done === true,
    };
  });

  return {
    slots,
    impact: {
      jobCount: slots.filter((slot) => slot.memberName).length,
      mean: 0,
      weight: 1,
      gap: 0,
    },
  };
}

export async function scheduleOpenings(slots: ScheduleSlot[]): Promise<ScheduleOpening[]> {
  const jobs = await Job.find().lean();
  const openings: ScheduleOpening[] = [];
  for (const job of jobs) {
    const jobId = String(job._id);
    for (const day of scheduledDays(job as { startDate?: string, endDate?: string, weekdays?: number[], days?: string[] })) {
      const filled = slots.filter((slot) => slot.day === day
        && (slot.jobId === jobId || (!slot.jobId && slot.jobName === job.name))
        && slot.memberName).length;
      const missing = job.requiredMembers - filled;
      if (missing <= 0) continue;
      openings.push({
        jobId,
        jobName: job.name,
        day,
        startHour: job.startHour,
        endHour: job.endHour,
        missing,
      });
    }
  }
  return openings.sort((left, right) => left.day.localeCompare(right.day) || left.startHour.localeCompare(right.startHour));
}
