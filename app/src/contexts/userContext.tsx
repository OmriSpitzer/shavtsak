import { createContext, useContext, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { type UserData } from '../../../shared/systemTypes.tsx'

// User Context Value
type UserContextValue = {
  user: UserData | null
  setUser: Dispatch<SetStateAction<UserData | null>>
}

// User Context
const UserContext = createContext<UserContextValue | null>(null)

// User Context's Provider
export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserData | null>(null)

  const value = useMemo(() => ({ user, setUser }), [user])

  return <UserContext value={value}>{children}</UserContext>
}

// User Context's Hook
export function useUser(): UserContextValue {
  const value = useContext(UserContext)
  if (!value) throw new Error('useUser must be used within UserProvider')
  return value
}
