import { Assignments } from './components/Assignments.tsx'
import { ActionBar, ActionBarProvider, useActionBarState } from './components/ActionBar.tsx'
import { Fairness } from './components/Fairness.tsx'
import { Jobs } from './components/Jobs.tsx'
import Navbar from './components/Navbar.tsx'
import { SectionMain } from './components/SectionMain.tsx'
import { SectionTitle } from './components/SectionTitle.tsx'
import { Users } from './components/Users.tsx'
import { useLoad } from './contexts/loadContext.tsx'
import { LoadingPage } from './pages/index.js'
import { createBrowserRouter, Navigate, Outlet, useMatches } from 'react-router'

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

const Gate = () => {
  const { status } = useLoad()
  if (status === 'loading' || status === 'failed') return <LoadingPage />
  return <Outlet />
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

export const router = createBrowserRouter([
  {
    element: <Gate />,
    children: [
      { path: '/login', element: <Navigate to="/" replace /> },
      { path: '/schedule', element: <Navigate to="/" replace /> },
      {
        element: (
          <ActionBarProvider>
            <App />
          </ActionBarProvider>
        ),
        children: [
          { index: true, element: <Fairness />, handle: { name: 'ניהול צדק' } },
          { path: 'assignments', element: <Assignments />, handle: { name: 'ניהול שיבוצים' } },
          { path: 'jobs', element: <Jobs />, handle: { name: 'ניהול משימות' } },
          { path: 'users', element: <Users />, handle: { name: 'ניהול משתמשים' } },
        ],
      },
    ],
  },
])

export default App
