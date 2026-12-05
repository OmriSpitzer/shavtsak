import { faBriefcase, faClipboardList, faScaleBalanced, faUsers } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'

// Navigation Bar entry
export type NavbarEntry = {
  key: string
  label?: string
  icon?: ReactNode
  onClick?: () => void
  goto: string
}

// Navigation Bar map of entries
export function orderedMap(): NavbarEntry[] {
  return [
    { key: 'fairness', label: 'ניהול צדק', icon: <FontAwesomeIcon icon={faScaleBalanced} />, goto: '/' },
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
  ]
}
