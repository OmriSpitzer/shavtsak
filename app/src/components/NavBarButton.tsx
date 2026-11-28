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
        `flex min-w-14 flex-1 flex-col items-center gap-1 rounded-2xl px-1 py-1 text-[10px] font-medium leading-tight transition ${
          isActive ? 'text-emerald-800' : 'text-emerald-900/45 hover:text-emerald-800'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`flex size-9 items-center justify-center rounded-2xl transition ${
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
