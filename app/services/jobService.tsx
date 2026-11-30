import { type JobRecord, type QualificationRecord, type UserData } from '@shared/systemTypes.tsx'
import { request } from './api.ts'

function authHeaders(user: UserData): HeadersInit {
  return {
    'x-user-id': user.uId,
    'x-authentication-id': user.authenticationId,
  }
}

export function listJobs(user: UserData): Promise<JobRecord[]> {
  return request<JobRecord[]>('/jobs', { headers: authHeaders(user) })
}

export function listQualifications(user: UserData): Promise<QualificationRecord[]> {
  return request<QualificationRecord[]>('/jobs/qualifications', { headers: authHeaders(user) })
}

export function createJob(user: UserData, job: Omit<JobRecord, 'id'>): Promise<JobRecord> {
  return request<JobRecord>('/jobs', {
    method: 'POST',
    headers: authHeaders(user),
    body: JSON.stringify(job),
  })
}

export function updateJob(user: UserData, id: string, job: Omit<JobRecord, 'id'>): Promise<JobRecord> {
  return request<JobRecord>(`/jobs/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: authHeaders(user),
    body: JSON.stringify(job),
  })
}

export function deleteJob(user: UserData, id: string): Promise<void> {
  return request<void>(`/jobs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(user),
  })
}
