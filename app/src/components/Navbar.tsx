import { orderedMap } from '../maps/navbarMap.tsx'
import { NavBarButton } from './NavBarButton.tsx'

// Navigation Bar
const Navbar = () => {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 px-2 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-lg items-center gap-0.5 rounded-3xl border border-white/80 bg-white/85 px-1 py-1 shadow-lg shadow-emerald-900/10 backdrop-blur-md">
        {/* Navigation buttons */}
        {orderedMap().map((entry) => (
          <NavBarButton key={entry.key} entry={entry} />
        ))}
      </div>
    </nav>
  )
}

export default Navbar
