import * as XLSX from 'xlsx'
import type { ScheduleSlot } from './systemTypes.tsx'

export type UserExcelRow = {
  name: string
  rank: string | null
  qualifications: readonly string[]
  days?: Readonly<Record<string, string>> | ReadonlyMap<string, string>
}

const HEBREW_WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']

function hebrewWeekday(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  if (!year || !month || !date) return ''
  return HEBREW_WEEKDAYS[new Date(year, month - 1, date).getDay()] ?? ''
}

function displayDate(day: string): string {
  const [year, month, date] = day.split('-')
  if (!year || !month || !date) return day
  return `${date}.${month}.${year}`
}

// Download every stored assignment. Past days stay in the sheet.
export function exportAssignmentsExcel(slots: readonly ScheduleSlot[]): void {
  const header = ['תאריך', 'יום', 'משימה', 'התחלה', 'סיום', 'משתמש', 'בוצע']
  const made = [...slots]
    .filter((slot) => Boolean(slot.memberId || slot.memberName))
    .sort((left, right) => (
      left.day.localeCompare(right.day)
      || left.startHour.localeCompare(right.startHour)
      || left.jobName.localeCompare(right.jobName, 'he')
      || (left.memberName ?? '').localeCompare(right.memberName ?? '', 'he')
    ))
  const rows = made.map((slot) => [
    displayDate(slot.day),
    hebrewWeekday(slot.day),
    slot.jobName,
    slot.startHour,
    slot.endHour,
    slot.memberName || 'ללא משתמש',
    slot.done ? 'כן' : 'לא',
  ])
  const sheet = XLSX.utils.aoa_to_sheet([header, ...rows])
  sheet['!cols'] = [
    { wch: 12 },
    { wch: 10 },
    { wch: 28 },
    { wch: 10 },
    { wch: 10 },
    { wch: 24 },
    { wch: 8 },
  ]
  const book = XLSX.utils.book_new()
  book.Workbook = { Views: [{ RTL: true }] }
  XLSX.utils.book_append_sheet(book, sheet, 'שיבוצים')
  XLSX.writeFile(book, 'שיבוצים.xlsx')
}

// Read the first sheet of an Excel file as rows.
export async function readFirstSheet(file: File): Promise<unknown[][]> {
  try {
    const book = XLSX.read(await file.arrayBuffer(), { type: 'array' })
    const sheetName = book.SheetNames[0]
    if (!sheetName) throw new Error('הקובץ אינו תקין')
    const rows = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[sheetName], { header: 1, defval: '', raw: true })
    if (rows.length === 0) throw new Error('הקובץ אינו תקין')
    return rows
  } catch (error) {
    if (error instanceof Error && error.message === 'הקובץ אינו תקין') throw error
    throw new Error('הקובץ אינו תקין')
  }
}

function dayEntries(days: UserExcelRow['days']): [string, string][] {
  if (!days) return []
  const entries = days instanceof Map ? [...days.entries()] : Object.entries(days)
  return entries
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .sort((left, right) => left[0].localeCompare(right[0]))
}

function dayStatus(value: string): string {
  if (value === 'home') return 'בית'
  if (value === 'miluim') return 'מילואים'
  return value
}

// Download every user: name, rank, qualifications, and each day.
export function exportUsersExcel(users: readonly UserExcelRow[]): void {
  const people = [...users].sort((left, right) => left.name.localeCompare(right.name, 'he'))
  const qualifications: string[] = []
  const dates: string[] = []
  for (const person of people) {
    for (const name of person.qualifications) {
      if (!qualifications.includes(name)) qualifications.push(name)
    }
    for (const [day] of dayEntries(person.days)) {
      if (!dates.includes(day)) dates.push(day)
    }
  }
  qualifications.sort((left, right) => left.localeCompare(right, 'he'))
  dates.sort((left, right) => left.localeCompare(right))
  const header = ['name', 'rank', ...qualifications, ...dates.map(displayDate)]
  const rows = people.map((person) => {
    const held = new Set(person.qualifications)
    const byDay = new Map(dayEntries(person.days))
    return [
      person.name,
      person.rank ?? '',
      ...qualifications.map((name) => held.has(name) ? 'V' : ''),
      ...dates.map((day) => dayStatus(byDay.get(day) ?? '')),
    ]
  })
  const sheet = XLSX.utils.aoa_to_sheet([header, ...rows])
  sheet['!cols'] = header.map((label, index) => ({ wch: index < 2 ? 18 : Math.max(12, label.length + 2) }))
  const book = XLSX.utils.book_new()
  book.Workbook = { Views: [{ RTL: true }] }
  XLSX.utils.book_append_sheet(book, sheet, 'משתמשים')
  XLSX.writeFile(book, 'sadak.xlsx')
}

export type FairnessExportMission = {
  id: string
  name: string
  jobId: string
  startHour: string
}

export type FairnessExportPerson = {
  name: string
  rank: string | null
  counts: Readonly<Record<string, number>>
}

export type FairnessExportJob = {
  id: string
  name: string
}

const TOTAL = 'סה״כ'

function sheetTitle(name: string, used: Set<string>): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim() || 'גיליון'
  let title = cleaned.slice(0, 31)
  let extra = 2
  while (used.has(title)) {
    const suffix = ` ${extra}`
    title = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`
    extra += 1
  }
  used.add(title)
  return title
}

function missionHeading(mission: FairnessExportMission, missions: readonly FairnessExportMission[]): string {
  const shared = missions.some((item) => item.id !== mission.id && item.name === mission.name)
  if (!shared) return mission.name
  return `${mission.name} ${mission.startHour}`
}

function countSheet(missions: readonly FairnessExportMission[], people: readonly FairnessExportPerson[]): XLSX.WorkSheet {
  const headings = missions.map((mission) => missionHeading(mission, missions))
  const header = ['שם', 'דרגה', ...headings, TOTAL]
  const body = people.map((person) => {
    const counts = missions.map((mission) => person.counts[mission.id] ?? 0)
    const sum = counts.reduce((total, count) => total + count, 0)
    return [person.name, person.rank ?? '', ...counts, sum]
  })
  const columnSums = missions.map((mission) => people.reduce((total, person) => total + (person.counts[mission.id] ?? 0), 0))
  const grand = columnSums.reduce((total, count) => total + count, 0)
  const sheet = XLSX.utils.aoa_to_sheet([header, ...body, [TOTAL, '', ...columnSums, grand]])
  sheet['!cols'] = header.map((label, index) => ({ wch: index === 0 ? 22 : Math.max(12, String(label).length + 2) }))
  return sheet
}

function byHourThenName(left: FairnessExportMission, right: FairnessExportMission): number {
  return left.startHour.localeCompare(right.startHour) || left.name.localeCompare(right.name, 'he') || left.id.localeCompare(right.id)
}

// Main sheet is every mission. Each other sheet is one תפקיד and the missions counted as that job.
export function exportFairnessExcel(
  people: readonly FairnessExportPerson[],
  missions: readonly FairnessExportMission[],
  jobs: readonly FairnessExportJob[],
): void {
  const roster = [...people].sort((left, right) => left.name.localeCompare(right.name, 'he'))
  const roles = [...jobs].sort((left, right) => left.name.localeCompare(right.name, 'he') || left.id.localeCompare(right.id))
  const ordered = roles.flatMap((job) => missions.filter((mission) => mission.jobId === job.id).sort(byHourThenName))
  const listed = new Set(ordered.map((mission) => mission.id))
  ordered.push(...missions.filter((mission) => !listed.has(mission.id)).sort(byHourThenName))

  const book = XLSX.utils.book_new()
  book.Workbook = { Views: [{ RTL: true }] }
  const used = new Set<string>()
  XLSX.utils.book_append_sheet(book, countSheet(ordered, roster), sheetTitle('משימות', used))
  for (const job of roles) {
    const own = ordered.filter((mission) => mission.jobId === job.id)
    if (own.length === 0) continue
    XLSX.utils.book_append_sheet(book, countSheet(own, roster), sheetTitle(job.name, used))
  }
  XLSX.writeFile(book, 'טבלת צדק.xlsx')
}
