import { Outlet } from 'react-router'
import Navbar from '../components/Navbar.tsx'

/* Home Page component */
export function HomePage() {
  return (
    <div className="flex h-dvh flex-col pb-28">
      <main className="min-h-0 flex-1 overflow-auto px-4 py-5">
        <div className="flex flex-col gap-4">
          <Outlet />
        </div>
      </main>
      <Navbar />
    </div>
  )
}
