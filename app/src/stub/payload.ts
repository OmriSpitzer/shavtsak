import { type UserData } from '../../../shared/systemTypes.tsx'

export type ActionModal =
  | 'personalSettings'
  | 'ownSchedule'
  | 'scheduleChange'
  | 'type1Management'
  | 'excelImport'
  | 'jobs'
  | 'transitionHours'
  | 'scheduleRun'
  | 'type2Approval'

export type ScheduleSlot = {
  jobName: string
  day: string
  startHour: string
  endHour: string
  memberName: string | null
}

export type StubJob = {
  name: string
  days: string[]
  requiredMembers: number
  startHour: string
  endHour: string
}

export type Impact = {
  jobCount: number
  mean: number
  weight: number
  gap: number
}

export type StubPayload = {
  user: UserData
  ui: {
    loader: boolean
    actionModal: ActionModal | null
  }
  interface: {
    schedule: ScheduleSlot[]
    jobs: StubJob[]
    impact: Impact
    roster: UserData[]
    requests: string[]
    transitionHours: {
      minimumHour: string
      latestHour: string
    } | null
  }
}

export const stubPayload: StubPayload = {
  user: {
    name: 'דנה לוי',
    type: 1,
    uId: '1',
    mId: '2',
    authenticationId: 'stub-auth-1',
  },
  ui: {
    loader: false,
    actionModal: null,
  },
  interface: {
    schedule: [
      {
        jobName: 'שמירה',
        day: '2026-01-01',
        startHour: '08:00',
        endHour: '16:00',
        memberName: 'דנה לוי',
      },
    ],
    jobs: [
      {
        name: 'שמירה',
        days: ['2026-01-01'],
        requiredMembers: 1,
        startHour: '08:00',
        endHour: '16:00',
      },
    ],
    impact: {
      jobCount: 1,
      mean: 1,
      weight: 1,
      gap: 0,
    },
    roster: [],
    requests: [],
    transitionHours: null,
  },
}
