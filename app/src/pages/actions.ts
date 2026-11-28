import type { UserType } from '../../../shared/systemTypes.tsx'
import type { ActionModal } from '../stub/payload.ts'

export const ACTIONS: { id: ActionModal; label: string; minType: UserType }[] = [
  { id: 'personalSettings', label: 'הגדרות', minType: 1 },
  { id: 'ownSchedule', label: 'השבצ״ק שלי', minType: 1 },
  { id: 'scheduleChange', label: 'בקשת שינוי', minType: 2 },
  { id: 'type1Management', label: 'ניהול סוג 1', minType: 2 },
  { id: 'excelImport', label: 'ייבוא מאקסל', minType: 2 },
  { id: 'jobs', label: 'תפקידים', minType: 2 },
  { id: 'transitionHours', label: 'שעות מעבר', minType: 2 },
  { id: 'scheduleRun', label: 'הרצת שבצ״ק', minType: 2 },
  { id: 'type2Approval', label: 'אישור סוג 2', minType: 3 },
]

export const ACTION_TITLES: Record<ActionModal, string> = {
  personalSettings: 'הגדרות אישיות',
  ownSchedule: 'השבצ״ק שלי',
  scheduleChange: 'בקשת שינוי',
  type1Management: 'ניהול סוג 1',
  excelImport: 'ייבוא מאקסל',
  jobs: 'תפקידים',
  transitionHours: 'שעות מעבר',
  scheduleRun: 'הרצת שבצ״ק',
  type2Approval: 'אישור סוג 2',
}
