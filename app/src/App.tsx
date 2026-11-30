import {
  AssignmentsPage, ErrorPage, HomeOverview, HomePage, JobsPage, LoadingPage, LoginPage, UsersPage
} from './pages/index.js'
import Schedule from './components/Schedule.tsx'
import { createBrowserRouter, Outlet, RouterProvider } from 'react-router'
import { ERROR_MESSAGE, useError } from './contexts/errorContext.tsx'
import { useLoad } from './contexts/loadContext.tsx'
import { useUser } from './contexts/userContext.tsx'

// App's Gatekeeper
const Gate = () => {
  const { error } = useError()
  const { status } = useLoad()
  const { user } = useUser()

  if (error === ERROR_MESSAGE) return <ErrorPage />
  if (status === 'loading' || status === 'failed') return <LoadingPage />
  if (!user) return <LoginPage />
  return <Outlet />
}

// App's Router
const router = createBrowserRouter([
  {
    element: <Gate />,
    children: [
      { path: '/login', element: <LoginPage /> },
      {
        path: '/',
        element: <HomePage />,
        children: [
          { index: true, element: <HomeOverview /> },
          { path: 'schedule', element: <Schedule isCalendar={true} /> },
          { path: 'assignments', element: <AssignmentsPage /> },
          { path: 'jobs', element: <JobsPage /> },
          { path: 'users', element: <UsersPage /> },
        ],
      },
    ],
  },
])

// App's Component
const App = () => {
  return <RouterProvider router={router} />
}

export default App
