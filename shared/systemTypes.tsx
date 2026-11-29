// User Types
export type UserType = 1 | 2 | 3

// Ranks, low to high. Compare sort order.
export const RANKS = ['חייל', 'מפקד', 'מ״מ', 'מ״פ'] as const
export type Rank = (typeof RANKS)[number]

// Home or miluim for one day in the period
export type DayStatus = 'home' | 'miluim'

// Error Data
export type ErrorData = {
    error: string | null
    setError: (message: string) => void
    clearError: () => void
}

// Stable API error. The message is Hebrew.
export type ApiErrorBody = {
    code: string
    message: string
}

// User Data
export type UserData = {
    name: string
    type: UserType
    uId: string
    mId: string
    authenticationId: string
}

// Inclusive home dates for one stretch away from miluim.
export type HomePeriod = {
    start: string
    end: string
}

// Stored user. Rank and day status may be missing until a type 2 or 3 sets them.
export type UserRecord = {
    name: string
    uId: string
    mId: string
    type: UserType
    rank: Rank | null
    qualifications: string[]
    weight: number
    days: Record<string, DayStatus>
    home: HomePeriod[]
}

// Job defined for specific days in a period
export type JobRecord = {
    id: string
    name: string
    days: string[]
    requiredMembers: number
    startHour: string
    endHour: string
    minRank: Rank
    maxRank: Rank
    qualifications: string[]
}

// Schedule window the algorithm uses. Work times are clock times, not dates.
export type TransitionHours = {
    homeMaxWorkTime: string
    miluimMinWorkTime: string
    startDate: string
    endDate: string
}

// Facts stored with an assignment. Later user edits do not rewrite it.
export type EligibilitySnapshot = {
    rank: Rank
    qualifications: string[]
    dayStatus: DayStatus
    weight: number
}

export type Assignment = {
    memberId: string
    jobId: string
    day: string
    slot: number
    eligibilitySnapshot: EligibilitySnapshot
}

export type ScheduleRequest = {
    id: string
    memberId: string
    jobId: string
    day: string
}

export type ActionKind =
    | 'users'
    | 'excelImport'
    | 'dayStatus'
    | 'jobs'
    | 'transitionHours'
    | 'scheduleRequest'
    | 'scheduleRun'
    | 'type2Approval'

export type ActionLogRow = {
    id: string
    at: string
    authenticationId: string
    kind: ActionKind
    applied: boolean
    detail: unknown
}

// One filled job on the shared schedule
export type ScheduleSlot = {
    jobName: string
    day: string
    startHour: string
    endHour: string
    memberName: string | null
}

// Counts shown with the shared schedule
export type Impact = {
    jobCount: number
    mean: number
    weight: number
    gap: number
}

export type UserImpact = Impact & {
    uId: string
    name: string
}

// Shared schedule
export type ScheduleData = {
    slots: ScheduleSlot[]
    impact: Impact
}

// One payload at entry. Type 2 and type 3 also receive roster, requests, and transition hours.
export type EntryPayload = {
    schedule: ScheduleData
    jobs: JobRecord[]
    impact: Impact
    impacts: UserImpact[]
    roster?: UserRecord[]
    requests?: ScheduleRequest[]
    transitionHours?: TransitionHours | null
}

export type EntryResponse = {
    authenticationId: string
    payload: EntryPayload
}
