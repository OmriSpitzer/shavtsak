import { faBriefcase, faCalendar, faClipboardList, faHouse, faRightFromBracket, faUsers } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { UserType } from '@shared/systemTypes.tsx'
import type { ReactNode } from 'react'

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
}

// Navigation Bar map of entries
export function orderedMap(type?: UserType | null): NavbarEntry[] {
  const entries: NavbarEntry[] = [
    { key: 'home', label: 'ראשי', icon: <FontAwesomeIcon icon={faHouse} />, goto: '/' },
    { key: 'schedule', label: 'השיבוץ שלי', icon: <FontAwesomeIcon icon={faCalendar} />, goto: '/schedule' },
  ]
  if (type === 2 || type === 3) {
    entries.push(
      {
        key: 'assignments',
        label: 'ניהול שיבוצים',
        icon: <FontAwesomeIcon icon={faClipboardList} />,
        goto: '/assignments',
      },
      {
        key: 'jobs',
        label: 'ניהול משימות',
        icon: <FontAwesomeIcon icon={faBriefcase} />,
        goto: '/jobs',
      },
      {
        key: 'users',
        label: 'ניהול משתמשים',
        icon: <FontAwesomeIcon icon={faUsers} />,
        goto: '/users',
      },
    )
  }
  return entries
}
