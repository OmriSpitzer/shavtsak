import { Assignments } from './components/Assignments.tsx'
import { ActionBarProvider } from './components/ActionBar.tsx'
import { Fairness } from './components/Fairness.tsx'
import { Gate } from './components/Gate.tsx'
import { Jobs } from './components/Jobs.tsx'
import { Users } from './components/Users.tsx'
import { createBrowserRouter, Navigate } from 'react-router'
import App from './App.tsx'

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
