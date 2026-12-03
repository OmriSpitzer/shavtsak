import type { DayStatus, EligibilitySnapshot, UserType } from '../../shared/systemTypes.tsx';

export type SchedulerInput = {
    users: SchedulerUser[]
    jobs: SchedulerJob[]
    ranks: SchedulerRank[]
    window: ScheduleWindow | null
    doneAssignments: SchedulerAssignment[]
  };
  
export type TimeRange = {
  start: number
  end: number
};

export type ScheduleWindow = {
  homeMaxWorkTime: string
  miluimMinWorkTime: string
  startDate: string
  endDate: string
};

export type SchedulerUser = {
  uId: string
  mId: string
  name: string
  type: UserType
  rank: string | null
  qualifications: string[]
  days: Record<string, DayStatus>
  home: { start: string; end: string }[]
};

export type SchedulerJob = {
  id: string
  name: string
  days: string[]
  requiredMembers: number
  startHour: string
  endHour: string
  minRank: string
  maxRank: string
  qualifications: string[]
  requireBreak: boolean
};

export type SchedulerAssignment = {
  memberId: string
  jobId: string
  day: string
  slot: number
  done: boolean
};

export type SchedulerRank = {
  name: string
  rankId: number
};

export type ScheduledAssignment = {
  memberId: string
  jobId: string
  day: string
  slot: number
  done: false
  eligibilitySnapshot: EligibilitySnapshot
};

export type StoredJob = {
  _id: unknown
  name: string
  startDate?: string
  endDate?: string
  weekdays?: number[]
  days?: string[]
  startHour: string
  endHour: string
  minRank: string
  maxRank: string
  qualifications?: string[]
  requireBreak?: boolean
};

export type StoredUser = {
  u_id: string
  m_id: string
  name: string
  type: UserType
  rank: string | null
  qualifications?: string[]
  days?: unknown
  home?: { start: Date | string, end: Date | string }[]
};

export type StoredAssignment = {
  _id: unknown
  memberId: string
  jobId: string
  day: string
  slot: number
};

export type EditContext = {
  jobs: StoredJob[]
  users: StoredUser[]
  assignments: StoredAssignment[]
  rankIds: Map<string, number>
  window: ScheduleWindow | null
  periodDays: string[]
};
