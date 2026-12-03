import { logoutUser } from '../../services/userService.tsx'
import { useUser } from '../contexts/userContext.tsx'
import { orderedMap, logoutEntry } from '../maps/navbarMap.tsx'
import { NavBarButton } from './NavBarButton.tsx'

// Navigation Bar
const Navbar = () => {
  const { user, setUser } = useUser()
  const logout = {
    ...logoutEntry,
    onClick: () => {
      if (user) logoutUser(user.authenticationId)
      setUser(null)
    },
  }

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 px-2 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-lg items-center gap-0.5 rounded-3xl border border-white/80 bg-white/85 px-1 py-1 shadow-lg shadow-emerald-900/10 backdrop-blur-md">
        {/* Navigation buttons */}
        {orderedMap(user?.type).map((entry) => (
          <NavBarButton key={entry.key} entry={entry} />
        ))}

        {/* Logout button */}
        <NavBarButton entry={logout} />
      </div>
    </nav>
  )
}

export default Navbar
