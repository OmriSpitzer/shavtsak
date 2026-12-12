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

// Run the schedule algorithm. day is the earliest day that received a new assignment.
export const runSchedule = (): Promise<{ assignmentCount: number, day: string | null }> => {
  return request<{ assignmentCount: number, day: string | null }>('/schedule', { method: 'POST' })
}

export const deleteSchedule = async (): Promise<ScheduleData> => {
  return request<ScheduleData>('/schedule', { method: 'DELETE' })
}

export const listBlockedAssignments = async (query: { jobId?: string, day?: string, assignmentId?: string, roster?: boolean }): Promise<{ blocked: string[] }> => {
  const params = new URLSearchParams()
  if (query.jobId) params.set('jobId', query.jobId)
  if (query.day) params.set('day', query.day)
  if (query.assignmentId) params.set('assignmentId', query.assignmentId)
  if (query.roster) params.set('roster', '1')
  return request<{ blocked: string[] }>(`/schedule/eligibility?${params.toString()}`)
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

export const retimeAssignment = async (id: string, startHour: string, endHour: string): Promise<ScheduleData> => {
  return request<ScheduleData>(`/schedule/assignment/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ startHour, endHour }),
  })
}

export const deleteAssignment = async (id: string): Promise<ScheduleData> => {
  return request<ScheduleData>(`/schedule/assignment/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export type AvailableMember = {
  name: string
  rank: string
}

export const getAvailableMembers = async (): Promise<AvailableMember[]> => {
  const body = await request<AvailableMember[] | string[]>('/schedule/available')
  return body.flatMap((item) => {
    if (typeof item === 'string') return item ? [{ name: item, rank: '' }] : []
    if (!item?.name) return []
    return [{ name: item.name, rank: item.rank ?? '' }]
  })
}
