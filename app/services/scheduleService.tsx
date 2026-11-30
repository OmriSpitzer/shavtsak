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
