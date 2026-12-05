import { type MissionRecord, type QualificationRecord } from '@shared/systemTypes.tsx'
import { request } from './api.ts'

// List all missions. No sign-in is required.
export const listJobs = (): Promise<MissionRecord[]> => {
  return request<MissionRecord[]>('/missions')
}

// List all qualifications. No sign-in is required.
export const listQualifications = (): Promise<QualificationRecord[]> => {
  return request<QualificationRecord[]>('/qualifications')
}

// Create a new job
export const createJob = async (job: Omit<MissionRecord, 'id'>): Promise<MissionRecord> => {
  // TODO: Create a new job
  return {} as MissionRecord
}

// Update a job by id
export const updateJob = async (id: string, job: Omit<MissionRecord, 'id'>): Promise<MissionRecord> => {
  // TODO: Update a job by id
  return {} as MissionRecord
}

// Delete a job by id
export const deleteJob = async (id: string): Promise<void> => {
  // TODO: Delete a job by id
  return
}
