import { useLoad } from '../contexts/loadContext.tsx'
import { LoadingPage } from '../pages/index.js'
import { Outlet } from 'react-router'

export function Gate() {
  const { status } = useLoad()
  if (status === 'loading' || status === 'failed') return <LoadingPage />
  return <Outlet />
}
