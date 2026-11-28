import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import type { NavbarEntry, NavbarIcon } from '../maps/navbarMap.tsx'

const itemClass = (isActive: boolean) =>
  `flex min-w-14 flex-1 flex-col items-center gap-1 rounded-2xl px-1 py-1 text-[10px] font-medium leading-tight transition ${
    isActive ? 'text-emerald-800' : 'text-emerald-900/45 hover:text-emerald-800'
  }`

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

const ICONS: Record<NavbarIcon, () => ReactNode> = {
  home: () => (
    <Icon>
      <path d="M4 11.2 12 4.5l8 6.7" />
      <path d="M7 10.2V19h10v-8.8" />
    </Icon>
  ),
  calendar: () => (
    <Icon>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3.5v3M16 3.5v3M4 10h16" />
    </Icon>
  ),
  gear: () => (
    <Icon>
      <path d="M10.2 3.7 9.6 5.6a6.4 6.4 0 0 0-1.5.9L6.3 5.7 4.9 7.1l.8 1.8a6.4 6.4 0 0 0-.9 1.5l-1.9.6v2.4l1.9.6c.2.5.5 1 .9 1.5l-.8 1.8 1.4 1.4 1.8-.8c.5.4 1 .7 1.5.9l.6 1.9h2.4l.6-1.9c.5-.2 1-.5 1.5-.9l1.8.8 1.4-1.4-.8-1.8c.4-.5.7-1 .9-1.5l1.9-.6V11l-1.9-.6a6.4 6.4 0 0 0-.9-1.5l.8-1.8-1.4-1.4-1.8.8a6.4 6.4 0 0 0-1.5-.9l-.6-1.9Z" />
      <circle cx="12" cy="12" r="2.3" />
    </Icon>
  ),
  grid: () => (
    <Icon>
      <rect x="5" y="5" width="6" height="6" rx="1" />
      <rect x="13" y="5" width="6" height="6" rx="1" />
      <rect x="5" y="13" width="6" height="6" rx="1" />
      <rect x="13" y="13" width="6" height="6" rx="1" />
    </Icon>
  ),
  logout: () => (
    <Icon>
      <path d="M14 6h4a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-4" />
      <path d="M11 12H4" />
      <path d="M7 8.5 4 12l3 3.5" />
    </Icon>
  ),
}

function IconFace({ icon, active }: { icon: NavbarIcon; active: boolean }) {
  return (
    <span
      className={`flex size-9 items-center justify-center rounded-2xl transition ${
        active ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25' : ''
      }`}
    >
      {ICONS[icon]()}
    </span>
  )
}

export function NavBarButton({ entry, onLogout }: { entry: NavbarEntry; onLogout: () => void }) {
  if (!entry.to) {
    return (
      <button
        type="button"
        aria-label={entry.label}
        onClick={onLogout}
        className="ms-1 flex size-11 shrink-0 items-center justify-center rounded-2xl bg-stone-200 text-stone-500 transition hover:bg-stone-300"
      >
        {ICONS[entry.icon]()}
      </button>
    )
  }

  return (
    <NavLink to={entry.to} end={entry.end} className={({ isActive }) => itemClass(isActive)}>
      {({ isActive }) => (
        <>
          <IconFace icon={entry.icon} active={isActive} />
          {entry.label}
        </>
      )}
    </NavLink>
  )
}
