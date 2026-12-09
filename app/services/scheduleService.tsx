import { type FairnessTable, type ScheduleData } from '@shared/systemTypes.tsx'
import { request } from './api.ts'


// Fairness table. One row per person, one count per job.
export const getFairnessTable = (): Promise<FairnessTable> => {
  return request<FairnessTable>('/schedule/fairness')
}

// Get the schedule. No sign-in is required.
export const getSchedule = (): Promise<ScheduleData> => {
  return request<ScheduleData>('/schedule')
}

// Update the schedule
export const updateSchedule = async (data: ScheduleData): Promise<void> => {
  // TODO: Update the schedule
  return
}

// Run the schedule algorithm. day is the earliest day that received a new assignment.
export const runSchedule = (): Promise<{ assignmentCount: number, day: string | null }> => {
  return request<{ assignmentCount: number, day: string | null }>('/schedule', { method: 'POST' })
}

export const deleteSchedule = async (): Promise<ScheduleData> => {
  return request<ScheduleData>('/schedule', { method: 'DELETE' })
}

export const createAssignment = async (jobId: string, day: string, memberId: string): Promise<ScheduleData> => {
  return request<ScheduleData>(`/schedule/assignment/${encodeURIComponent(jobId)}`, {
    method: 'POST',
    body: JSON.stringify({ day, memberId }),
  })
}

export const changeAssignment = async (id: string, memberId: string): Promise<ScheduleData> => {
  return request<ScheduleData>(`/schedule/assignment/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ memberId }),
  })
}

export const deleteAssignment = async (id: string): Promise<ScheduleData> => {
  return request<ScheduleData>(`/schedule/assignment/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
