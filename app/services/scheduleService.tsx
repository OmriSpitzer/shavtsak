import { type ScheduleData } from '@shared/systemTypes.tsx'
import { request } from './api.ts'

// Get the schedule 
export async function getSchedule(): Promise<ScheduleData | null> {
  try {
    return await request<ScheduleData>('/schedule')
  } catch {
    return null
  }
}

// Import a schedule from a source
export async function importSchedule(source: string): Promise<void> {
  await request<void>('/schedule/import', {
    method: 'POST',
    body: JSON.stringify({ source }),
  })
}

// Update the schedule
export async function updateSchedule(data: ScheduleData): Promise<void> {
  await request<void>('/schedule', {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

// Run the schedule algorithm
export async function runSchedule(): Promise<void> {
  await request<void>('/schedule/run', { method: 'POST' })
}
