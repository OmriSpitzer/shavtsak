import { ActionBar, useActionBarState } from './components/ActionBar.tsx'
import Navbar from './components/Navbar.tsx'
import { SectionMain } from './components/SectionMain.tsx'
import { SectionTitle } from './components/SectionTitle.tsx'
import { Outlet, useMatches } from 'react-router'

type SectionHandle = {
  name?: string
}

function useSectionName(): string {
  const matches = useMatches()
  for (let index = matches.length - 1; index >= 0; index -= 1) {
    const name = (matches[index].handle as SectionHandle | undefined)?.name
    if (name) return name
  }
  return 'ניהול צדק'
}

function App() {
  const name = useSectionName()
  const { actions, notice } = useActionBarState()

  return (
    <div className="flex h-dvh flex-col pb-20">
      <main className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-4 py-5">
        <div className="shrink-0">
          <SectionTitle title={name} />
        </div>
        <SectionMain>
          <Outlet />
        </SectionMain>
        <ActionBar actions={actions} notice={notice} />
      </main>
      <Navbar />
    </div>
  )
}

export default App
