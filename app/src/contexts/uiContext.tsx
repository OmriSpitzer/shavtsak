/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

// Ui Context Value
type UiContextValue = {
  darkMode: boolean
  toggleDarkMode: () => void
}

// Ui Context
const UiContext = createContext<UiContextValue | null>(null)

// Constants
export const GRASS_X = 3
export const GRASS_Y = 6

export function UiProvider({ children }: { children: ReactNode }) {
  const [darkMode, setDarkMode] = useState(false)

  // Toggle the dark mode
  const toggleDarkMode = useCallback(() => {
    setDarkMode((current) => !current)
  }, [])

  // Return the value
  const value = useMemo(
    () => ({ darkMode, toggleDarkMode }),
    [darkMode, toggleDarkMode],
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
