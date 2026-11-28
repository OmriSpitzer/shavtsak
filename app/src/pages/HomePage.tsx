import { Outlet, useNavigate } from 'react-router'
import { Navbar } from '../components/Navbar.tsx'
import { useLoad, useUser } from '../contexts/index.js'
import { ACTIONS } from './actions.ts'

/* Home Page component */
export function HomePage() {
  const { user, setUser } = useUser()
  const { stopLoading } = useLoad()
  const navigate = useNavigate()
  const allowed = ACTIONS.filter((action) => user !== null && user.type >= action.minType)

  return (
    <div className="flex h-dvh flex-col pb-28">
      <main className="min-h-0 flex-1 overflow-auto px-4 py-5">
        <div className="flex flex-col gap-4">
          <Outlet />
        </div>
      </main>
      <Navbar
        actions={allowed}
        onLogout={() => {
          setUser(null)
          navigate('/')
          stopLoading()
        }}
      />
    </div>
  )
}
