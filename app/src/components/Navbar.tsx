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
      if (user) logoutUser(user.uId, user.mId)
      setUser(null)
    },
  }

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-lg items-center gap-1 rounded-[1.75rem] border border-white/80 bg-white/85 px-2 py-2 shadow-xl shadow-emerald-900/10 backdrop-blur-md">
        {/* Navigation buttons */}
        {orderedMap().map((entry) => (
          <NavBarButton key={entry.key} entry={entry} />
        ))}

        {/* Logout button */}
        <NavBarButton entry={logout} />
      </div>
    </nav>
  )
}

export default Navbar
