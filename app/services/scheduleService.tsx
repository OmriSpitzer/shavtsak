import {type ScheduleData } from '../../shared/systemTypes.tsx'


// One schedule for every user
const PREDEFINED_SCHEDULE: ScheduleData = {
  slots: [
    {
      jobName: 'שמירה',
      day: '2026-01-01',
      startHour: '08:00',
      endHour: '16:00',
      memberName: 'דנה לוי',
    },
  ],
  impact: {
    jobCount: 1,
    mean: 1,
    weight: 1,
    gap: 0,
  },
}

export async function getSchedule(): Promise<ScheduleData | null> {
  // TODO: read the shared schedule from Redis through the API
  return PREDEFINED_SCHEDULE
}

export async function importSchedule(_source: string): Promise<void> {
  // TODO: import the shared schedule and replace the Redis cache
}

export async function updateSchedule(_data: ScheduleData): Promise<void> {
  // TODO: update one slot in the shared Redis schedule
}

export async function runSchedule(): Promise<void> {
  // TODO: rebuild the shared schedule and write it to Redis
}
