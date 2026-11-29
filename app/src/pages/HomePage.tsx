import { Outlet, useLocation } from 'react-router'
import Navbar from '../components/Navbar.tsx'
import { SectionMain } from '../components/SectionMain.tsx'
import { SectionTitle } from '../components/SectionTitle.tsx'
import { orderedMap } from '../maps/navbarMap.tsx'

/* Home Page component */
export function HomePage() {
  const { pathname } = useLocation()
  const title = orderedMap().find((entry) => entry.goto === pathname)?.label ?? 'ראשי'

  return (
    <div className="flex h-dvh flex-col pb-28">
      {/* Main container */}
      <main className="flex flex-col min-h-0 flex-1 overflow-auto px-4 py-5 gap-2">
        {/* Title */}
        <SectionTitle title={title} />

        {/* Main content */}
        <SectionMain>
          <Outlet />
        </SectionMain>
      </main>

      {/* Navbar */}
      <Navbar />
    </div>
  )
}
