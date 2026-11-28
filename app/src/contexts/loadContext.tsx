
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { loginUser } from '../../services/userService.tsx'
import { useUser } from './userContext.tsx'

// Constants
const ENTRY_DELAY_MS = 700

// Load Status Types
type LoadStatus = 'idle' | 'loading' | 'failed' | 'ready'

// Load Context Value
type LoadContextValue = {
  status: LoadStatus
  message: string | null
  startLoading: (identifier: string) => Promise<void>
  retryLoading: () => void
  stopLoading: () => void
}

// Load Context
const LoadContext = createContext<LoadContextValue | null>(null)

// Load Context's Provider
export function LoadProvider({ children }: { children: ReactNode }) {
  const { setUser } = useUser()
  const [status, setStatus] = useState<LoadStatus>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const identifierRef = useRef('')
  const timerRef = useRef<number | null>(null)

  // Clear the timer
  const clearTimer = useCallback(() => {
    if (timerRef.current === null) return
    window.clearTimeout(timerRef.current)
    timerRef.current = null
  }, [])

  // Start loading and resolve when the entry delay ends
  const startLoading = useCallback((identifier: string) => {
    const id = identifier.trim()
    if (!id) return Promise.resolve()

    identifierRef.current = id
    setStatus('loading')
    setMessage(null)
    clearTimer()

    return new Promise<void>((resolve) => {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        resolve()
      }, ENTRY_DELAY_MS)
    })
  }, [clearTimer])

  // Retry loading
  const retryLoading = useCallback(() => {
    const id = identifierRef.current
    if (!id) return

    void (async () => {
      await startLoading(id)
      const user = await loginUser(id)
      if (!user) {
        setStatus('failed')
        setMessage('מספר זהות או מספר אישי לא תקין')
        return
      }
      setUser(user)
      setStatus('idle')
      setMessage(null)
    })()
  }, [startLoading, setUser])

  // Stop loading
  const stopLoading = useCallback(() => {
    clearTimer()
    identifierRef.current = ''
    setStatus('idle')
    setMessage(null)
  }, [clearTimer])

  // Clear the timer on unmount
  useEffect(() => clearTimer, [clearTimer])

  // Return the value
  const value = useMemo(
    () => ({ status, message, startLoading, retryLoading, stopLoading }),
    [status, message, startLoading, retryLoading, stopLoading],
  )

  return <LoadContext value={value}>{children}</LoadContext>
}

// Custom hook to use the LoadContext
export function useLoad(): LoadContextValue {
  const value = useContext(LoadContext)
  if (!value) throw new Error('useLoad must be used within LoadProvider')
  return value
}
