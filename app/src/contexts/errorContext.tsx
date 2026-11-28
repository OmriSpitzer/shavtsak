import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { type ErrorData } from '../../../shared/systemTypes.tsx'

// Constants
export const MAX_WIDTH = 720
export const ERROR_MESSAGE = 'האפליקציה זמינה למשתמשים בנייד בלבד'

// Context component
const ErrorContext = createContext<ErrorData | null>(null)


// Error Context's Provider
export function ErrorProvider({ children }: { children: ReactNode }) {
  const [error, setErrorState] = useState<string | null>(null)

  // Set the error message
  const setError = useCallback((message: string) => {
    setErrorState(message)
  }, [])

  // Clear the error message
  const clearError = useCallback(() => {
    setErrorState(null)
  }, [])

  // Return the value
  const value = useMemo(
    () => ({ error, setError, clearError }),
    [error, setError, clearError],
  )

  return <ErrorContext value={value}>{children}</ErrorContext>
}

// Custom hook to use the ErrorContext
export function useError(): ErrorData {
  const value = useContext(ErrorContext)
  if (!value) throw new Error('useError must be used within ErrorProvider')
  return value
}
