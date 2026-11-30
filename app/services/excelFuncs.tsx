import { read, utils, writeFile } from 'xlsx'
import type { ScheduleSlot } from '@shared/systemTypes.tsx'

export type ExcelCell = string | number | boolean | null

export type ExcelTable = {
  name: string
  rows: ExcelCell[][]
}

const SCHEDULE_HEADERS = ['יום', 'משימה', 'שם החייל', 'דרגה', 'התחלה', 'סיום', 'בוצע'] as const

function columnWidths(rows: ExcelCell[][]): { wch: number }[] {
  const count = rows.reduce((max, row) => Math.max(max, row.length), 0)
  return Array.from({ length: count }, (_, index) => {
    const longest = rows.reduce((max, row) => {
      const value = row[index]
      const length = value === null || value === undefined ? 0 : String(value).length
      return Math.max(max, length)
    }, 8)
    return { wch: Math.min(longest + 2, 36) }
  })
}

function workbook(tables: ExcelTable[]) {
  const book = utils.book_new()
  book.Workbook = { Views: [{ RTL: true }] }
  for (const table of tables) {
    const sheet = utils.aoa_to_sheet(table.rows)
    sheet['!cols'] = columnWidths(table.rows)
    utils.book_append_sheet(book, sheet, table.name.slice(0, 31) || 'גיליון')
  }
  return book
}

// Download one or more sheets as an .xlsx file.
export function exportExcel(filename: string, tables: ExcelTable[]): void {
  const name = filename.toLowerCase().endsWith('.xlsx') ? filename : `${filename}.xlsx`
  writeFile(workbook(tables), name, { bookType: 'xlsx' })
}

// Read every sheet from an uploaded workbook. The first row of each sheet is the header row.
export async function uploadExcel(file: File): Promise<ExcelTable[]> {
  const book = read(await file.arrayBuffer(), { type: 'array' })
  return book.SheetNames.map((name) => ({
    name,
    rows: utils.sheet_to_json<ExcelCell[]>(book.Sheets[name], {
      header: 1,
      defval: null,
      raw: false,
    }),
  }))
}

function scheduleRows(slots: ScheduleSlot[], ranks: ReadonlyMap<string, string>): ExcelCell[][] {
  const ordered = [...slots].sort((left, right) => (
    left.day.localeCompare(right.day)
    || left.startHour.localeCompare(right.startHour)
    || left.jobName.localeCompare(right.jobName, 'he')
  ))
  return [
    [...SCHEDULE_HEADERS],
    ...ordered.map((slot) => [
      slot.day,
      slot.jobName || 'שיבוץ',
      slot.memberName || 'ללא משתמש',
      slot.memberId ? ranks.get(slot.memberId) ?? '' : '',
      slot.startHour,
      slot.endHour,
      slot.done ? 'בוצע' : 'לא בוצע',
    ]),
  ]
}

// Download the shared schedule as שיבוצים.xlsx. Ranks are keyed by user id.
export function exportScheduleExcel(slots: ScheduleSlot[], ranks: ReadonlyMap<string, string>): void {
  exportExcel('שיבוצים', [{ name: 'שיבוצים', rows: scheduleRows(slots, ranks) }])
}
