import { SectionBackground } from '../section'
import { navigationMap } from './'
import { NavBarButton } from '../buttons'
import type { NavbarEntry } from '../globals/types'

/**
 * Navigation Bar component
 */
const Navbar = () => {
  return (
    <nav className="px-2 w-full flex justify-center">
      <SectionBackground row={true} center={true} dense={true} fullLength={false}>
        {/* Navigation buttons */}
        {navigationMap.map((entry: NavbarEntry) => (
          <NavBarButton key={entry.key} entry={entry} />
        ))}
      </SectionBackground>
    </nav>
  )
}

export default Navbar
