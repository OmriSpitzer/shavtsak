import type { EligibilitySnapshot } from '../../shared/systemTypes.tsx';

export type PresenceStatus = 'home' | 'miluim' | 'go' | 'return'

export type SchedulerInput = {
    users: SchedulerUser[]
    jobs: SchedulerJob[]
    ranks: SchedulerRank[]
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
  name: string
  rank: string | null
  qualifications: string[]
  statusTimestamp: Date | string | null
  status: PresenceStatus
  statusHours: number
  statusTomorrow: PresenceStatus
  statusTomorrowHours: number
  statusDayAfterTomorrow: PresenceStatus
  statusDayAfterTomorrowHours: number
};

export type SchedulerJob = {
  id: string
  name: string
  fairnessJobId: string
  days: string[]
  minMembers: number
  startHour: string
  endHour: string
  minRank: string
  maxRank: string
  qualifications: string[]
  requireBreak: boolean
  preferLastPatrol: boolean
};

export type SchedulerAssignment = {
  memberId: string
  jobId: string
  day: string
  slot: number
  done: boolean
  startHour?: string
  endHour?: string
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
  jobId?: string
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
  preferLastPatrol?: boolean
  requiredMembers?: number
  minMembers?: number
  maxMembers?: number
};

export type StoredUser = {
  name: string
  rank: string | null
  qualifications?: string[]
  status?: string
  status_hours?: number
  status_timestamp?: Date | string | null
  status_tomorrow?: string
  status_tomorrow_hours?: number
  status_day_after_tomorrow?: string
  status_day_after_tomorrow_hours?: number
};

export type StoredAssignment = {
  _id: unknown
  memberId: string
  jobId: string
  day?: string
  startHour?: string
  endHour?: string
  timestamp?: Date | string
};

export type EditContext = {
  jobs: StoredJob[]
  users: StoredUser[]
  assignments: StoredAssignment[]
  rankIds: Map<string, number>
};
