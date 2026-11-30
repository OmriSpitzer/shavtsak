import { type ScheduleData, type UserData } from '@shared/systemTypes.tsx'
import { request } from './api.ts'

function authHeaders(user: UserData): HeadersInit {
  return {
    'x-user-id': user.uId,
    'x-authentication-id': user.authenticationId,
  }
}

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
export function runSchedule(user: UserData): Promise<{ assignments: number }> {
  return request<{ assignments: number }>('/schedule/run', {
    method: 'POST',
    headers: authHeaders(user),
  })
}

export function deleteSchedule(user: UserData): Promise<void> {
  return request<void>('/schedule', {
    method: 'DELETE',
    headers: authHeaders(user),
  })
}

export function createAssignment(user: UserData, jobId: string, day: string, memberId: string): Promise<ScheduleData> {
  return request<ScheduleData>('/schedule/assignments', {
    method: 'POST',
    headers: authHeaders(user),
    body: JSON.stringify({ jobId, day, memberId }),
  })
}

export function changeAssignment(user: UserData, id: string, memberId: string): Promise<ScheduleData> {
  return request<ScheduleData>(`/schedule/assignments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: authHeaders(user),
    body: JSON.stringify({ memberId }),
  })
}

export function deleteAssignment(user: UserData, id: string): Promise<ScheduleData> {
  return request<ScheduleData>(`/schedule/assignments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(user),
  })
}
