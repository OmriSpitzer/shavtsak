import { NavLink } from 'react-router'
import type { NavbarEntry } from '../globals/types'
import './color.css'

/**
 * Navigation Bar button
 * @param {NavbarEntry} entry - The entry of the navigation bar
 */
const NavBarButton = ({ entry }: { entry: NavbarEntry }) => {
  return (
    <NavLink
      to={entry.goto}
      end={entry.goto === '/'}
      className={({ isActive }) =>
        `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-0.5 py-0.5 text-center text-sm font-medium leading-tight transition 
      ${isActive ? 'button-active' : 'button-inactive'}`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`flex size-8 items-center justify-center rounded-xl text-sm transition 
              ${isActive ? 'button-icon-active' : 'button-icon-inactive'}`}
          >
            {entry.icon}
          </span>
          {entry.label}
        </>
      )}
    </NavLink>
  )
}

export default NavBarButton