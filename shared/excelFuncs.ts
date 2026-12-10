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

function sheetDate(day: string): string {
  const [year, month, date] = day.split('-')
  if (!year || !month || !date) return day
  return `${date.padStart(2, '0')}.${month.padStart(2, '0')}.${year}`
}

function slotDay(slot: ScheduleSlot): string {
  if (typeof slot.day === 'string') return slot.day.slice(0, 10)
  const month = String(slot.day.getMonth() + 1).padStart(2, '0')
  const date = String(slot.day.getDate()).padStart(2, '0')
  return `${slot.day.getFullYear()}-${month}-${date}`
}

const TIME_BANDS = ['6:00-10:00', '10:00-14:00', '14:00-18:00', '18:00-22:00', '22:00-02:00', '02:00-06:00']
const COLUMN_TITLES = ['ש"ג', 'מערבית', 'סיור דרומי', 'סיור צפוני', 'כרמל', 'מטבח', 'תורן רס"פ']
const HEADER_FILLS = [3, 2, 4, 3, 3, 2, 4]
const GUARD_ROWS: Record<string, number> = {
  'בוקר': 0,
  'צהריים': 1,
  'אחה״צ': 2,
  'אחה"צ': 2,
  'ערב': 3,
  'לילה': 4,
  'עם שחר': 5,
}

function personName(slot: ScheduleSlot): string {
  return slot.memberName || slot.memberId || ''
}

function sortedNames(slots: readonly ScheduleSlot[]): string[] {
  return slots.map(personName).filter(Boolean).sort((left, right) => left.localeCompare(right, 'he'))
}

function hourRange(slots: readonly ScheduleSlot[]): string {
  const slot = slots[0]
  if (!slot) return ''
  return `${slot.startHour} - ${slot.endHour}`
}

function named(slots: readonly ScheduleSlot[], name: string): ScheduleSlot[] {
  return slots.filter((slot) => slot.jobName === name)
}

function guardRow(jobName: string): number {
  const period = jobName.split(' - ').slice(1).join(' - ')
  return GUARD_ROWS[period] ?? 0
}

function patrolText(slots: readonly ScheduleSlot[], patrol: string, commander: string): string {
  const crew = named(slots, patrol)
  const leaders = named(slots, commander)
  if (crew.length === 0 && leaders.length === 0) return ''
  const lines = [hourRange(crew.length > 0 ? crew : leaders)]
  const leaderNames = sortedNames(leaders)
  if (leaderNames.length > 0) lines.push(`מפקד: ${leaderNames.join(', ')}`)
  lines.push(...sortedNames(crew))
  return lines.join('\n')
}

function readinessText(slots: readonly ScheduleSlot[], crewName: string, commanderName: string): string {
  const crew = named(slots, crewName)
  const leaders = named(slots, commanderName)
  if (crew.length === 0 && leaders.length === 0) return ''
  const lines = [hourRange(crew.length > 0 ? crew : leaders)]
  const leaderNames = sortedNames(leaders)
  if (leaderNames.length > 0) lines.push(`מפקד: ${leaderNames.join(', ')}`)
  lines.push(...sortedNames(crew))
  return lines.join('\n')
}

function dutyText(slots: readonly ScheduleSlot[], name: string): string {
  const crew = named(slots, name)
  if (crew.length === 0) return ''
  return [hourRange(crew), ...sortedNames(crew)].join('\n')
}

function headerFill(day: string): number {
  const [year, month, date] = day.split('-').map(Number)
  if (!year || !month || !date) return HEADER_FILLS[0]
  return HEADER_FILLS[new Date(year, month - 1, date).getDay()] ?? HEADER_FILLS[0]
}

function xmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function columnLetter(index: number): string {
  let n = index + 1
  let label = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    label = String.fromCharCode(65 + rem) + label
    n = Math.floor((n - 1) / 26)
  }
  return label
}

function richRun(text: string, underline: boolean): string {
  return `<r><rPr>${underline ? '<u/>' : ''}<sz val="14"/><color theme="1"/><rFont val="Calibri"/></rPr><t xml:space="preserve">${xmlText(text)}</t></r>`
}

function richText(value: string): string {
  const lines = value.split('\n')
  const runs: string[] = []
  lines.forEach((line, index) => {
    if (index > 0) runs.push(richRun('\n', false))
    if (index === 0 && /\d/.test(line)) {
      runs.push(richRun(line, true))
      return
    }
    if (line.startsWith('מפקד')) {
      runs.push(richRun('מפקד', true))
      runs.push(richRun(line.slice('מפקד'.length), false))
      return
    }
    runs.push(richRun(line, false))
  })
  return `<is>${runs.join('')}</is>`
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of data) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function zipStore(files: { name: string, text: string }[]): Uint8Array {
  const encoder = new TextEncoder()
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0
  for (const file of files) {
    const name = encoder.encode(file.name)
    const data = encoder.encode(file.text)
    const crc = crc32(data)
    const local = new Uint8Array(30 + name.length + data.length)
    const view = new DataView(local.buffer)
    view.setUint32(0, 0x04034b50, true)
    view.setUint16(4, 20, true)
    view.setUint32(14, crc, true)
    view.setUint32(18, data.length, true)
    view.setUint32(22, data.length, true)
    view.setUint16(26, name.length, true)
    local.set(name, 30)
    local.set(data, 30 + name.length)
    locals.push(local)
    const central = new Uint8Array(46 + name.length)
    const centralView = new DataView(central.buffer)
    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint16(4, 20, true)
    centralView.setUint16(6, 20, true)
    centralView.setUint32(16, crc, true)
    centralView.setUint32(20, data.length, true)
    centralView.setUint32(24, data.length, true)
    centralView.setUint16(28, name.length, true)
    centralView.setUint32(42, offset, true)
    central.set(name, 46)
    centrals.push(central)
    offset += local.length
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0)
  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)
  endView.setUint32(0, 0x06054b50, true)
  endView.setUint16(8, files.length, true)
  endView.setUint16(10, files.length, true)
  endView.setUint32(12, centralSize, true)
  endView.setUint32(16, offset, true)
  const out = new Uint8Array(offset + centralSize + end.length)
  let cursor = 0
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, cursor)
    cursor += part.length
  }
  return out
}

function stylesXml(): string {
  const fonts = [
    '<font><sz val="12"/><color theme="1"/><name val="Calibri"/></font>',
    '<font><sz val="25"/><color theme="1"/><name val="Calibri"/></font>',
    '<font><b/><sz val="25"/><color theme="1"/><name val="Calibri"/></font>',
    '<font><color theme="1"/><name val="Calibri"/></font>',
    '<font><b/><sz val="21"/><color theme="1"/><name val="Calibri"/></font>',
    '<font><b/><color theme="1"/><name val="Calibri"/></font>',
    '<font><sz val="14"/><color theme="1"/><name val="Calibri"/></font>',
    '<font><u/><sz val="14"/><color theme="1"/><name val="Calibri"/></font>',
    '<font><b/><sz val="28"/><color theme="1"/><name val="Calibri"/></font>',
    '<font><sz val="28"/><color theme="1"/><name val="Calibri"/></font>',
  ]
  const fills = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="lightGray"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor rgb="FFFFF2CC"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF9CB9C"/><bgColor rgb="FFF9CB9C"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFC9DAF8"/><bgColor rgb="FFC9DAF8"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FF000000"/><bgColor rgb="FF000000"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/><bgColor rgb="FFD9D9D9"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor rgb="FFFFFFFF"/></patternFill></fill>',
  ]
  const borders = [
    '<border/>',
    '<border><left style="thick"><color rgb="FF000000"/></left><right style="thick"><color rgb="FF000000"/></right><top style="thick"><color rgb="FF000000"/></top><bottom style="thick"><color rgb="FF000000"/></bottom></border>',
    '<border><right style="thin"><color rgb="FF000000"/></right><top style="thick"><color rgb="FF000000"/></top><bottom style="thick"><color rgb="FF000000"/></bottom></border>',
    '<border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thick"><color rgb="FF000000"/></top><bottom style="thick"><color rgb="FF000000"/></bottom></border>',
    '<border><left style="thin"><color rgb="FF000000"/></left><right style="thick"><color rgb="FF000000"/></right><top style="thick"><color rgb="FF000000"/></top><bottom style="thick"><color rgb="FF000000"/></bottom></border>',
    '<border><left style="thick"><color rgb="FF000000"/></left><right style="thick"><color rgb="FF000000"/></right><bottom style="thin"><color rgb="FF000000"/></bottom></border>',
    '<border><right style="thin"><color rgb="FF000000"/></right><bottom style="thin"><color rgb="FF000000"/></bottom></border>',
    '<border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><bottom style="thin"><color rgb="FF000000"/></bottom></border>',
    '<border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right></border>',
    '<border><left style="thick"><color rgb="FF000000"/></left><right style="thick"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom></border>',
    '<border><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom></border>',
    '<border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom></border>',
    '<border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top></border>',
    '<border><left style="thick"><color rgb="FF000000"/></left><right style="thick"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thick"><color rgb="FF000000"/></bottom></border>',
    '<border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom></border>',
  ]
  const xf = (font: number, fill: number, border: number, align: string) => (
    `<xf fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${align}</xf>`
  )
  const center = '<alignment horizontal="center" vertical="center" wrapText="1"/>'
  const right = '<alignment horizontal="right" vertical="top" wrapText="1"/>'
  const styles = [
    xf(0, 0, 0, center),
    xf(1, 2, 0, center),
    xf(1, 3, 0, center),
    xf(1, 4, 0, center),
    xf(2, 2, 0, center),
    xf(2, 3, 0, center),
    xf(2, 4, 0, center),
    xf(3, 2, 0, center),
    xf(3, 3, 0, center),
    xf(3, 4, 0, center),
    xf(3, 5, 0, center),
    xf(3, 6, 1, center),
    xf(4, 3, 2, center),
    xf(4, 3, 3, center),
    xf(4, 3, 4, center),
    xf(5, 7, 5, center),
    xf(6, 0, 6, right),
    xf(6, 0, 7, right),
    xf(7, 0, 8, right),
    xf(5, 7, 9, center),
    xf(6, 0, 10, right),
    xf(6, 0, 11, right),
    xf(3, 0, 7, right),
    xf(3, 0, 8, right),
    xf(7, 0, 12, right),
    xf(5, 7, 13, center),
    xf(3, 0, 0, center),
    xf(7, 0, 7, right),
    xf(7, 0, 11, right),
    xf(8, 2, 0, center),
    xf(8, 3, 0, center),
    xf(8, 4, 0, center),
    xf(9, 2, 0, center),
    xf(9, 3, 0, center),
    xf(9, 4, 0, center),
    xf(3, 6, 14, center),
    xf(4, 3, 14, center),
    xf(5, 7, 14, center),
    xf(6, 0, 14, right),
  ]
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf fontId="0" fillId="0" borderId="0" xfId="0"/></cellStyleXfs><cellXfs count="${styles.length}">${styles.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
}

function headerStyle(fill: number, bold: boolean, name = false): number {
  if (name) return fill === 2 ? 7 : fill === 4 ? 9 : 8
  if (bold) return fill === 2 ? 4 : fill === 4 ? 6 : 5
  return fill === 2 ? 1 : fill === 4 ? 3 : 2
}

function officerLabelStyle(fill: number): number {
  return fill === 2 ? 29 : fill === 4 ? 31 : 30
}

function officerNameStyle(fill: number): number {
  return headerStyle(fill, false, true)
}

function tableStyle(row: number, col: number): number {
  if (row === 3 && col === 0) return 35
  if (row === 3) return 36
  if (col === 0) return 37
  return 38
}

function sheetXml(day: string, rows: string[][]): string {
  const fill = headerFill(day)
  const lines: string[] = []
  const lastCol = 30
  const lastRow = 40
  for (let excelRow = 1; excelRow <= lastRow; excelRow += 1) {
    const row = rows[excelRow - 1] ?? []
    const height = excelRow === 1 ? 42.75 : excelRow === 2 || excelRow === 11 ? 19.5 : excelRow >= 3 && excelRow <= 9 ? 64 : 15
    const cells: string[] = []
    for (let col = 0; col <= lastCol; col += 1) {
      const value = row[col] ?? ''
      const black = col >= 8 || excelRow >= 12
      let style = 0
      if (black) style = 10
      else if (excelRow === 1) {
        if (col === 4 || col === 7) style = 10
        else if (col === 5) style = officerLabelStyle(fill)
        else if (col === 6) style = officerNameStyle(fill)
        else if (col === 1 || col === 3) style = headerStyle(fill, true)
        else style = headerStyle(fill, false)
      } else if (excelRow === 2 || excelRow === 10) style = 10
      else if (excelRow === 11) style = col <= 1 ? 26 : 10
      else if (excelRow >= 3 && excelRow <= 9) style = tableStyle(excelRow, col)
      const rich = Boolean(value) && excelRow >= 4 && excelRow <= 9 && col >= 3
      const text = value ? (rich ? richText(value) : `<is><t xml:space="preserve">${xmlText(value)}</t></is>`) : ''
      cells.push(`<c r="${columnLetter(col)}${excelRow}" s="${style}"${value ? ' t="inlineStr"' : ''}>${text}</c>`)
    }
    lines.push(`<row r="${excelRow}" ht="${height}" customHeight="1">${cells.join('')}</row>`)
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews><sheetFormatPr customHeight="1" defaultColWidth="11.22" defaultRowHeight="15"/><cols><col customWidth="1" min="1" max="1" width="16.78"/><col customWidth="1" min="2" max="8" width="20.78"/></cols><sheetData>${lines.join('')}</sheetData><mergeCells count="10"><mergeCell ref="D4:D5"/><mergeCell ref="D6:D7"/><mergeCell ref="D8:D9"/><mergeCell ref="E4:E5"/><mergeCell ref="E6:E7"/><mergeCell ref="E8:E9"/><mergeCell ref="F4:F6"/><mergeCell ref="F7:F9"/><mergeCell ref="G4:G9"/><mergeCell ref="H4:H9"/></mergeCells></worksheet>`
}

export function assignmentsWorkbookBytes(slots: readonly ScheduleSlot[]): Uint8Array {
  const made = slots.filter((slot) => Boolean(slot.memberId || slot.memberName))
  const byDay = new Map<string, ScheduleSlot[]>()
  for (const slot of made) {
    const day = slotDay(slot)
    const list = byDay.get(day) ?? []
    list.push(slot)
    byDay.set(day, list)
  }
  const createdAt = createdStamp()
  const days = [...byDay.keys()].sort()
  const sheets = days.length === 0
    ? [{ name: 'שיבוצים', rows: dayRows(new Date().toISOString().slice(0, 10), [], createdAt), day: new Date().toISOString().slice(0, 10) }]
    : days.map((day) => ({ name: sheetDate(day), rows: dayRows(day, byDay.get(day) ?? [], createdAt), day }))
  const files = [
    { name: '[Content_Types].xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sheet, index) => `<sheet name="${xmlText(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')}</Relationships>` },
    { name: 'xl/styles.xml', text: stylesXml() },
    ...sheets.map((sheet, index) => ({ name: `xl/worksheets/sheet${index + 1}.xml`, text: sheetXml(sheet.day, sheet.rows) })),
  ]
  return zipStore(files)
}

function createdStamp(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`
}

function dayRows(day: string, slots: readonly ScheduleSlot[], createdAt: string): string[][] {
  const rows: string[][] = [
    ['יום:', hebrewWeekday(day), 'תאריך:', sheetDate(day), '', 'קצין מוצב:', sortedNames(named(slots, 'קצין מוצב')).join(', '), ''],
    ['', '', '', '', '', '', '', ''],
    ['', ...COLUMN_TITLES],
    ...TIME_BANDS.map((label) => [label, '', '', '', '', '', '', '']),
    ['', '', '', '', '', '', '', ''],
    ['זמן יצירה:', createdAt, '', '', '', '', '', ''],
  ]
  for (const slot of slots) {
    if (slot.jobName.startsWith('שמירה ש״ג') || slot.jobName.startsWith('שמירה ש"ג')) {
      const row = 3 + guardRow(slot.jobName)
      rows[row][1] = [rows[row][1], personName(slot)].filter(Boolean).join('\n')
    } else if (slot.jobName.startsWith('שמירה מערבית')) {
      const row = 3 + guardRow(slot.jobName)
      rows[row][2] = [rows[row][2], personName(slot)].filter(Boolean).join('\n')
    }
  }
  rows[3][3] = patrolText(slots, 'סיור דרומי - בוקר', 'מפקד סיור דרומי - בוקר')
  rows[5][3] = patrolText(slots, 'סיור דרומי - צהריים', 'מפקד סיור דרומי - צהריים')
  rows[7][3] = patrolText(slots, 'סיור דרומי - ערב', 'מפקד סיור דרומי - ערב')
  rows[3][4] = patrolText(slots, 'סיור צפוני - בוקר', 'מפקד סיור צפוני - בוקר')
  rows[5][4] = patrolText(slots, 'סיור צפוני - צהריים', 'מפקד סיור צפוני - צהריים')
  rows[7][4] = patrolText(slots, 'סיור צפוני - ערב', 'מפקד סיור צפוני - ערב')
  rows[3][5] = readinessText(slots, 'כיתת כוננות - יום', 'מפקד כיתת כוננות - יום')
  rows[6][5] = readinessText(slots, 'כיתת כוננות - לילה', 'מפקד כיתת כוננות - לילה')
  rows[3][6] = dutyText(slots, 'מטבח')
  rows[3][7] = dutyText(slots, 'תורנות רספ')
  return rows
}

// Download assignments in the daily שיבוצים layout. Past days stay in the workbook.
export function exportAssignmentsExcel(slots: readonly ScheduleSlot[]): void {
  const bytes = assignmentsWorkbookBytes(slots)
  const copy = new Uint8Array(bytes)
  const blob = new Blob([copy], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'שיבוצים.xlsx'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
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
