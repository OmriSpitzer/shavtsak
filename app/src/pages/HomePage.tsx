import { Outlet, useLocation } from 'react-router'
import Navbar from '../components/Navbar.tsx'
import { SectionMain } from '../components/SectionMain.tsx'
import { SectionTitle } from '../components/SectionTitle.tsx'
import { useUser } from '../contexts/userContext.tsx'
import { orderedMap } from '../maps/navbarMap.tsx'

/* Home Page component */
export function HomePage() {
  const { pathname } = useLocation()
  const { user } = useUser()
  const title = orderedMap(user?.type).find((entry) => entry.goto === pathname)?.label
    ?? (pathname === '/users'
      ? 'ניהול משתמשים'
      : pathname === '/assignments'
        ? 'ניהול שיבוצים'
        : pathname === '/jobs'
          ? 'ניהול משימות'
          : 'ראשי')
  const aboveNavbar = pathname === '/schedule'
  const ownSections = pathname === '/assignments'

  return (
    <div className={`flex h-dvh flex-col ${aboveNavbar ? 'pb-44' : 'pb-20'}`}>
      {/* Main container */}
      <main className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-4 py-5">
        {/* Title */}
        <div className="shrink-0">
          <SectionTitle title={title} />
        </div>

        {/* Main content */}
        {ownSections ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <Outlet />
          </div>
        ) : (
          <SectionMain>
            <Outlet />
          </SectionMain>
        )}
      </main>

      {/* Navbar */}
      <Navbar />
    </div>
  )
}
