import { NavLink } from 'react-router'
import type { NavbarEntry } from '../maps/navbarMap.tsx'

// Navigation Bar button
export function NavBarButton({ entry }: { entry: NavbarEntry }) {
  return (
    <NavLink
      to={entry.goto}
      end={entry.goto === '/'}
      onClick={() => entry.onClick?.()}
      className={({ isActive }) =>
        `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-0.5 py-0.5 text-center text-[9px] font-medium leading-tight transition ${
          isActive ? 'text-emerald-800' : 'text-emerald-900/45 hover:text-emerald-800'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`flex size-7 items-center justify-center rounded-xl text-xs transition ${
              isActive ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25' : ''
            }`}
          >
            {entry.icon}
          </span>
          {entry.label}
        </>
      )}
    </NavLink>
  )
}
