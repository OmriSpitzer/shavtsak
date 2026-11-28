import type { ActionModal } from '../stub/payload.ts'

export type NavbarAction = {
  id: ActionModal
  label: string
}

export type NavbarIcon = 'home' | 'calendar' | 'gear' | 'grid' | 'logout'

export type NavbarEntry = {
  key: string
  label: string
  icon: NavbarIcon
  to?: string
  end?: boolean
}

const ICONS: Record<ActionModal, NavbarIcon> = {
  ownSchedule: 'calendar',
  personalSettings: 'gear',
  scheduleChange: 'grid',
  type1Management: 'grid',
  excelImport: 'grid',
  jobs: 'grid',
  transitionHours: 'grid',
  scheduleRun: 'grid',
  type2Approval: 'grid',
}

export function orderedMap(actions: NavbarAction[]): NavbarEntry[] {
  const schedule = actions.find((action) => action.id === 'ownSchedule')
  const settings = actions.find((action) => action.id === 'personalSettings')
  const rest = actions.filter((action) => action.id !== 'ownSchedule' && action.id !== 'personalSettings')
  const ordered = [...(schedule ? [schedule] : []), ...rest, ...(settings ? [settings] : [])]

  return [
    { key: 'home', label: 'ראשי', icon: 'home', to: '/', end: true },
    ...ordered.map((action) => ({
      key: action.id,
      label: action.label,
      icon: ICONS[action.id],
      to: `/page/${action.id}`,
    })),
    { key: 'logout', label: 'יציאה', icon: 'logout' },
  ]
}
