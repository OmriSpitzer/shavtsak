import { faBriefcase, faClipboardList, faScaleBalanced, faUsers } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { NavbarEntry } from '../globals/types'


// Navigation Bar map of entries
const navigationMap: NavbarEntry[] = [
  {
    key: 'fairness',
    label: 'ניהול צדק',
    icon: <FontAwesomeIcon icon={faScaleBalanced} />,
    goto: '/'
  },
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

export default navigationMap