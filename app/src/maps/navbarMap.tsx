import { faCalendar, faHouse, faRightFromBracket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { logoutUser } from '../../services/userService.tsx'

// Navigation Bar entry
export type NavbarEntry = {
  key: string
  label?: string
  icon?: ReactNode
  onClick?: () => void
  goto: string
}

// Logout unique entry
export const logoutEntry: NavbarEntry = { 
  key: 'logout', 
  label: 'יציאה', 
  icon: <FontAwesomeIcon icon={faRightFromBracket} />,
  goto: '/login',
  onClick: logoutUser,
}

// Navigation Bar map of entries
export function orderedMap(): NavbarEntry[] {
  return [
    { key: 'home', label: 'ראשי', icon: <FontAwesomeIcon icon={faHouse} />, goto: '/', },
    { key: 'schedule', label: 'השיבוץ שלי', icon: <FontAwesomeIcon icon={faCalendar} />, goto: '/schedule', },
  ]
}
