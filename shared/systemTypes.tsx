// Catalog names, low to high. Several names share one rank id. Compare this order on a job.
export const RANKS = ['חייל', 'מפקד', 'סמל', 'מ״מ', 'רס״פ', 'מ״פ', 'סמ״פ', 'סמג״ד', 'מג״ד'] as const
export type Rank = (typeof RANKS)[number]

// Home or miluim for one day in the period
export type DayStatus = 'home' | 'miluim'

// Attendance for today, tomorrow, and the day after. Leaving and returning are allowed on each of those days.
export type TodayStatus = 'home' | 'miluim' | 'go' | 'return'
export type LaterStatus = TodayStatus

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
    authenticationId: string
}

// User row on the management list. Rank and qualifications feed the Excel sheet.
export type DirectoryUser = UserData & {
    rank: string | null
    rankColor: string | null
    qualifications: string[]
    days: Record<string, DayStatus>
    status: TodayStatus
    statusHours: number
    statusTomorrow: LaterStatus
    statusTomorrowHours: number
    statusDayAfter: LaterStatus
    statusDayAfterHours: number
    statusTimestamp: string | null
}

// People on ניהול משתמשים, plus whether status timestamps are current on the server.
export type UserDirectory = {
    users: DirectoryUser[]
    statusCurrent: boolean
    statusUpdatedAt: string | null
}

// Stored user. Rank and day status may be missing until they are set.
export type UserRecord = {
    name: string
    rank: Rank | null
    qualifications: string[]
    days: Record<string, DayStatus>
}

export type ManagedAssignment = {
    jobName: string
    day: string
    startHour: string
    endHour: string
    done: boolean
}

export type ManagedUser = {
    name: string
    rank: Rank | null
    qualifications: string[]
    unitDays: number
    homeDays: number
    assignments: ManagedAssignment[]
}

export type DayCounts = {
    unitDays: number
    homeDays: number
}

export type UserUpdate = {
    name: string
    rank: string | null
    qualifications: string[]
    days: Record<string, DayStatus>
}

export type UserImportResult = {
    created: number
    updated: number
}

export type StatusImportResult = {
    updated: number
}

// Sunday is 0, matching the local calendar. Saturday is 6.
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const
export type Weekday = (typeof WEEKDAYS)[number]

export const WEEKDAY_LABELS: Record<Weekday, string> = {
    0: 'א׳',
    1: 'ב׳',
    2: 'ג׳',
    3: 'ד׳',
    4: 'ה׳',
    5: 'ו׳',
    6: 'ש׳',
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function realDate(value: string): Date | null {
    if (!ISO_DATE.test(value)) return null
    const [year, month, day] = value.split('-').map(Number)
    const date = new Date(year, month - 1, day)
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
    return date
}

// Dates from start through end whose weekday is selected. An empty selection matches nothing.
export function datesInRange(startDate: string, endDate: string, weekdays: readonly number[]): string[] {
    const start = realDate(startDate)
    const end = realDate(endDate)
    if (!start || !end || endDate < startDate) return []
    const allowed = new Set(weekdays)
    const dates: string[] = []
    const cursor = new Date(start.getTime())
    while (cursor.getTime() <= end.getTime()) {
        if (allowed.has(cursor.getDay())) {
            const month = String(cursor.getMonth() + 1).padStart(2, '0')
            const day = String(cursor.getDate()).padStart(2, '0')
            dates.push(`${cursor.getFullYear()}-${month}-${day}`)
        }
        cursor.setDate(cursor.getDate() + 1)
    }
    return dates
}

// New jobs store a date range and weekdays. Older jobs stored each date in `days`.
export function scheduledDays(job: {
    startDate?: string
    endDate?: string
    weekdays?: readonly number[]
    days?: readonly string[]
}): string[] {
    if (job.startDate && job.endDate && job.weekdays && job.weekdays.length > 0) {
        return datesInRange(job.startDate, job.endDate, job.weekdays)
    }
    return (job.days ?? []).filter((day) => realDate(day)).sort()
}

export function jobCalendar(job: {
    startDate?: string
    endDate?: string
    weekdays?: readonly number[]
    days?: readonly string[]
}): { startDate: string, endDate: string, weekdays: Weekday[] } | null {
    if (job.startDate && job.endDate && realDate(job.startDate) && realDate(job.endDate) && job.endDate >= job.startDate) {
        const weekdays = WEEKDAYS.filter((day) => job.weekdays?.includes(day))
        if (weekdays.length > 0) return { startDate: job.startDate, endDate: job.endDate, weekdays }
    }
    const days = (job.days ?? []).filter((day) => realDate(day)).sort()
    if (days.length === 0) return null
    const weekdays = WEEKDAYS.filter((weekday) => days.some((day) => realDate(day)?.getDay() === weekday))
    if (weekdays.length === 0) return null
    return { startDate: days[0], endDate: days[days.length - 1], weekdays }
}

// Hebrew name and English name. MongoDB assigns the id.
export type QualificationRecord = {
    id: string
    name: string
    english: string
}

// Individual job counted on טבלת צדק. Several missions can share one job.
export type JobRecord = {
    id: string
    name: string
}

// Mission on selected weekdays between a start date and an end date.
// An end hour at or before the start hour finishes the next day.
// jobId is the individual job this mission counts as.
export type MissionRecord = {
    id: string
    name: string
    jobId: string
    startDate: string
    endDate: string
    weekdays: Weekday[]
    minMembers: number
    maxMembers: number
    startHour: string
    endHour: string
    minRank: string
    maxRank: string
    qualifications: string[]
    requireBreak: boolean
    preferLastPatrol: boolean
}

// Military rank row from the catalog.
export type RankRecord = {
    id: string
    name: string
    rankId: number
    color: string | null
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
    done: boolean
}

export type ScheduleRequest = {
    id: string
    memberId: string
    jobId: string
    day: string
}

// One filled job on the shared schedule
export type ScheduleSlot = {
    id?: string
    jobName: string
    day: string | Date
    startHour: string
    endHour: string
    jobId?: string
    memberId?: string
    memberName: string | null
    weight?: number
    done: boolean
}

// Required seats that still have no member.
export type ScheduleOpening = {
    jobId?: string
    jobName: string
    day: string | Date
    startHour: string
    endHour: string
    missing: number
}

// Counts shown with the shared schedule
export type Impact = {
    jobCount: number
    mean: number
    weight: number
    gap: number
}

export type UserImpact = Impact & {
    name: string
}

// טבלת צדק. counts[i] is how many assignments link this person to jobs[i] through a mission.
export type FairnessTable = {
    jobs: { id: string, name: string }[]
    rows: {
        name: string
        counts: number[]
    }[]
}

// Shared schedule
export type ScheduleData = {
    slots: ScheduleSlot[]
    impact: Impact
    openings?: ScheduleOpening[]
}

// One payload at entry. Type 2 and type 3 also receive roster, requests, and transition hours.
export type EntryPayload = {
    schedule: ScheduleData
    jobs: JobRecord[]
    missions: MissionRecord[]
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