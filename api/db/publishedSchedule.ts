import type { ScheduleData } from '../../shared/systemTypes.tsx';
import { Assignment } from './assignments.ts';
import { Job } from './jobs.ts';
import { User } from './users.ts';

export async function loadPublishedSchedule(): Promise<ScheduleData> {
  const [assignments, jobs, users] = await Promise.all([
    Assignment.find().lean(),
    Job.find().lean(),
    User.find().lean(),
  ]);

  const slots = assignments.map((assignment) => {
    const job = jobs.find((item) => String(item._id) === assignment.jobId);
    const member = users.find((item) => item.u_id === assignment.memberId);
    return {
      jobName: job?.name ?? '',
      day: assignment.day,
      startHour: job?.startHour ?? '',
      endHour: job?.endHour ?? '',
      memberName: member?.name ?? null,
    };
  });

  // TODO: fill impact from the scheduling algorithm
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
