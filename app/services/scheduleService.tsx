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

// Run the schedule algorithm
export const runSchedule = async (): Promise<{ assignmentCount: number }> => {
  // TODO: Run the schedule algorithm
  return { assignmentCount: 0 }
}

export const deleteSchedule = async (): Promise<void> => {
  // TODO: Delete the schedule
  return
}

export const createAssignment = async (jobId: string, day: string, memberId: string): Promise<ScheduleData> => {
  // TODO: Create an assignment
  return { slots: [], impact: { jobCount: 0, mean: 0, weight: 0, gap: 0 } }
}

export const changeAssignment = async (id: string, memberId: string): Promise<ScheduleData> => {
  // TODO: Change an assignment by id
  return { slots: [], impact: { jobCount: 0, mean: 0, weight: 0, gap: 0 } }
}

export const deleteAssignment = async (id: string): Promise<ScheduleData> => {
  // TODO: Delete an assignment by id
  return { slots: [], impact: { jobCount: 0, mean: 0, weight: 0, gap: 0 } }
}
