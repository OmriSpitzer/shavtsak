import { NavBarButton } from './NavBarButton.tsx'
import { orderedMap, type NavbarAction } from '../maps/navbarMap.tsx'

export type { NavbarAction }

export function Navbar({ actions, onLogout }: { actions: NavbarAction[]; onLogout: () => void }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-lg items-center gap-1 rounded-[1.75rem] border border-white/80 bg-white/85 px-2 py-2 shadow-xl shadow-emerald-900/10 backdrop-blur-md">
        {orderedMap(actions).map((entry) => (
          <NavBarButton key={entry.key} entry={entry} onLogout={onLogout} />
        ))}
      </div>
    </nav>
  )
}
