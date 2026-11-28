// User Types
export type UserType = 1 | 2 | 3

// Error Data
export type ErrorData = {
    error: string | null
    setError: (message: string) => void
    clearError: () => void
}

// User Data
export type UserData = {
    name: string
    type: UserType
    uId: string
    mId: string
    authenticationId: string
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

// Shared schedule
export type ScheduleData = {
    slots: ScheduleSlot[]
    impact: Impact
}