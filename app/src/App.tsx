import { ActionBar, useActionBarState } from './components/ActionBar.tsx'
import { Navbar } from './components/navbar'
import { SectionMain, SectionTitle } from './components/section'
import { Outlet, useMatches } from 'react-router'

/**
 * Main application component
 */
const App = () => {
  const { actions, notice } = useActionBarState()
  const matches = useMatches()

  // Retrieve the section name
  const sectionName = (): string => {
    for (let index = matches.length - 1; index >= 0; index -= 1) {
      const name = (matches[index].handle as { name?: string } | undefined)?.name
      if (name) return name
    }
    return ''
  }

  return (
    <div className="flex h-dvh flex-col pb-5">
      <main className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-4 py-5">
        {/* Section title */}
        {sectionName() && <SectionTitle title={sectionName()} />}

        {/* Section main */}
        <SectionMain>
          <Outlet />
        </SectionMain>

        {/* Action bar */}
        <ActionBar actions={actions} notice={notice} />
      </main>

      {/* Navbar */}
      <Navbar />
    </div>
  )
}

export default App
