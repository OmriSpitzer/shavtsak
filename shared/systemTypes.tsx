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
