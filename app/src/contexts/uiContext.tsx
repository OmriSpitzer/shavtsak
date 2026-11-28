/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ERROR_MESSAGE, MAX_WIDTH, useError } from './errorContext.tsx'

// Ui Context Value
type UiContextValue = {
  isMobile: boolean
  darkMode: boolean
  toggleDarkMode: () => void
}

// Ui Context
const UiContext = createContext<UiContextValue | null>(null)

// Constants
export const GRASS_X = 3
export const GRASS_Y = 6

function isPhoneSize(): boolean {
  return Math.min(window.innerWidth, window.innerHeight) <= MAX_WIDTH
}

export function UiProvider({ children }: { children: ReactNode }) {
  const { error, setError, clearError } = useError()
  const [isMobile, setIsMobile] = useState(isPhoneSize)
  const [darkMode, setDarkMode] = useState(false)

  // Measure on load and again whenever the window size changes
  useEffect(() => {
    const checkIsMobile = () => setIsMobile(isPhoneSize())

    checkIsMobile()
    window.addEventListener('resize', checkIsMobile)
    return () => window.removeEventListener('resize', checkIsMobile)
  }, [])

  // Show error message if the screen is smaller than the maximum width
  useEffect(() => {
    if (!isMobile) {
      setError(ERROR_MESSAGE)
      return
    }
    if (error === ERROR_MESSAGE) clearError()
  }, [isMobile, error, setError, clearError])

  // Toggle the dark mode
  const toggleDarkMode = useCallback(() => {
    setDarkMode((current) => !current)
  }, [])

  // Return the value
  const value = useMemo(
    () => ({ isMobile, darkMode, toggleDarkMode }),
    [isMobile, darkMode, toggleDarkMode],
  )

  return (
    <UiContext value={value}>
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 -z-10 ${darkMode ? 'app-bg-dark' : 'app-bg-light'}`}
      >
        {/* Background Doodles */}
        <div
          className="absolute inset-0 opacity-40 [container-type:size]"
          style={{
            backgroundImage: "url('/grass_background.svg')",
            backgroundRepeat: 'repeat',
            backgroundSize: `max(calc(100cqw / ${GRASS_X}), calc(100cqh / ${GRASS_Y})) max(calc(100cqw / ${GRASS_X}), calc(100cqh / ${GRASS_Y}))`,
          }}
        />
      </div>
      {children}
    </UiContext>
  )
}

// Custom hook to use the UiContext
export function useUi(): UiContextValue {
  const value = useContext(UiContext)
  if (!value) throw new Error('useUi must be used within UiProvider')
  return value
}
