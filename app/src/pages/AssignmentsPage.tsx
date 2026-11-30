import { useEffect, useRef, useState } from 'react'
import { faCalendarPlus, faCalendarXmark, faCheck, faChevronLeft, faChevronRight, faDownload, faFileExport, faPen, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { exportScheduleExcel } from '../../services/excelFuncs.tsx'
import { deleteSchedule, getSchedule, runSchedule } from '../../services/scheduleService.tsx'
import { listUsers } from '../../services/userService.tsx'
import { type ScheduleSlot } from '@shared/systemTypes.tsx'
import { SectionMain } from '../components/SectionMain.tsx'
import { useUser } from '../contexts/userContext.tsx'

const DAY_LABELS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']

const ACTIONS: { key: string, label: string, icon: IconDefinition, kind: 'slot' | 'export' | 'run' | 'clear' }[] = [
  { key: 'add', label: 'הוספה', icon: faPlus, kind: 'slot' },
  { key: 'change', label: 'שינוי', icon: faPen, kind: 'slot' },
  { key: 'delete', label: 'מחיקה', icon: faTrash, kind: 'slot' },
  { key: 'export', label: 'ייצוא', icon: faFileExport, kind: 'export' },
  { key: 'run', label: 'יצירת שיבוץ', icon: faCalendarPlus, kind: 'run' },
  { key: 'clear', label: 'מחיקת השיבוץ', icon: faCalendarXmark, kind: 'clear' },
]

type ExportPhase = 'idle' | 'downloading' | 'done'

function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function startOfToday(): Date {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

function hebrewDate(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  if (!year || !month || !date) return day
  return new Date(year, month - 1, date).toLocaleDateString('he-IL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

function monthCells(anchor: Date): Array<Date | null> {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const count = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()
  const cells: Array<Date | null> = Array.from({ length: first.getDay() }, () => null)
  for (let day = 1; day <= count; day += 1) {
    cells.push(new Date(anchor.getFullYear(), anchor.getMonth(), day))
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

function slotKey(slot: ScheduleSlot): string {
  return `${slot.jobName}-${slot.startHour}-${slot.endHour}-${slot.memberName ?? ''}`
}

function DayColumn({
  day,
  slots,
  selectedKey,
  onSelect,
}: {
  day: string
  slots: ScheduleSlot[]
  selectedKey: string | null
  onSelect: (key: string) => void
}) {
  const ordered = [...slots].sort((left, right) => left.startHour.localeCompare(right.startHour))

  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-sm font-medium text-emerald-950">{hebrewDate(day)}</p>
      {ordered.length === 0 ? (
        <p className="m-0 text-sm text-emerald-800">אין שיבוצים</p>
      ) : (
        ordered.map((slot) => {
          const key = slotKey(slot)
          const selected = selectedKey === key
          return (
            <button
              key={key}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(key)}
              className={`flex flex-col gap-1 rounded-2xl border px-3 py-3 text-start ${selected ? 'border-emerald-300 bg-emerald-100' : 'border-emerald-100 bg-emerald-50/70'}`}
            >
              <p className="m-0 font-medium text-emerald-950">{slot.jobName || 'שיבוץ'}</p>
              <p className="m-0 text-sm text-emerald-900">{slot.memberName || 'ללא משתמש'}</p>
              <p className="m-0 text-sm text-emerald-800" dir="ltr">{slot.startHour}–{slot.endHour}</p>
              <p className="m-0 text-sm text-emerald-900">{slot.done ? 'בוצע' : 'לא בוצע'}</p>
            </button>
          )
        })
      )}
    </div>
  )
}

export function AssignmentsPage() {
  const { user } = useUser()
  const [slots, setSlots] = useState<ScheduleSlot[] | null>(null)
  const [monthOffset, setMonthOffset] = useState(0)
  const [selectedDay, setSelectedDay] = useState(() => dateKey(startOfToday()))
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null)
  const [action, setAction] = useState<string | null>(null)
  const [exportPhase, setExportPhase] = useState<ExportPhase>('idle')
  const [runStep, setRunStep] = useState<0 | 1 | 2>(0)
  const [deleteStep, setDeleteStep] = useState<0 | 1>(0)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<{ text: string, tone: 'ok' | 'error' } | null>(null)
  const exportLock = useRef(false)
  const exportTimer = useRef<number | null>(null)
  const today = startOfToday()
  const todayKey = dateKey(today)
  const anchor = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1)
  const cells = monthCells(anchor)
  const monthLabel = anchor.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })

  useEffect(() => {
    let active = true
    void getSchedule().then((schedule) => {
      if (!active) return
      setSlots(schedule?.slots ?? [])
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => () => {
    if (exportTimer.current !== null) window.clearTimeout(exportTimer.current)
  }, [])

  if (!user || (user.type !== 2 && user.type !== 3)) {
    return <p className="m-0 text-sm font-medium text-red-700">אין הרשאה לנהל שיבוצים</p>
  }
  if (!slots) {
    return <p className="m-0 text-sm text-emerald-800">טוען שיבוץ...</p>
  }

  const selected = selectedDay === null ? [] : slots.filter((slot) => slot.day === selectedDay)
  const chooseDay = (key: string) => {
    if (key === selectedDay) return
    setSelectedSlot(null)
    setAction(null)
    setSelectedDay(key)
  }
  const chooseSlot = (key: string) => {
    const next = selectedSlot === key ? null : key
    setSelectedSlot(next)
    if (!next) setAction(null)
  }
  const reload = async () => {
    const schedule = await getSchedule()
    const next = schedule?.slots ?? []
    setSlots(next)
    setSelectedSlot(null)
    setAction(null)
    return next
  }

  const showMonthOf = (day: string) => {
    const [year, month] = day.split('-').map(Number)
    if (!year || !month) return
    const now = startOfToday()
    setMonthOffset((year - now.getFullYear()) * 12 + (month - 1 - now.getMonth()))
    setSelectedDay(day)
  }

  const createSchedule = async () => {
    if (!user || pending) return
    setPending(true)
    setNotice(null)
    try {
      const result = await runSchedule(user)
      const next = await reload()
      const firstDay = [...next].map((slot) => slot.day).sort()[0]
      if (firstDay) showMonthOf(firstDay)
      setRunStep(0)
      setNotice({
        text: result.assignments > 0
          ? `נוצרו ${result.assignments} שיבוצים`
          : 'אין משתמשים עם דרגה וימים לשיבוץ',
        tone: 'ok',
      })
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'יצירת השיבוץ נכשלה', tone: 'error' })
    } finally {
      setPending(false)
    }
  }

  const clearSchedule = async () => {
    if (!user || pending) return
    setPending(true)
    setNotice(null)
    try {
      await deleteSchedule(user)
      await reload()
      setDeleteStep(0)
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'מחיקת השיבוץ נכשלה', tone: 'error' })
    } finally {
      setPending(false)
    }
  }

  const startExport = () => {
    if (exportLock.current) return
    exportLock.current = true
    setExportPhase('downloading')
    exportTimer.current = window.setTimeout(() => {
      exportTimer.current = null
      void listUsers(user).then((people) => {
        const ranks = new Map(people.map((person) => [person.uId, person.rank ?? '']))
        exportScheduleExcel(slots, ranks)
        setExportPhase('done')
      }).catch(() => {
        exportLock.current = false
        setExportPhase('idle')
      })
    }, 600)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <aside className="order-last mt-auto shrink-0">
        <div className="flex flex-col gap-1 rounded-xl border border-emerald-100 bg-white px-1 py-1 text-center shadow-md shadow-emerald-900/5">
          {runStep === 1 && (
            <div className="flex flex-col gap-1">
              <p className="m-0 text-[11px] text-emerald-900">השיבוץ החדש יחליף שיבוצים שלא בוצעו. להמשיך?</p>
              <div className="flex gap-2">
                <button type="button" disabled={pending} onClick={() => setRunStep(2)} className="flex-1 rounded-xl bg-emerald-600 px-2 py-1.5 text-xs font-medium text-white disabled:opacity-50">המשך</button>
                <button type="button" disabled={pending} onClick={() => setRunStep(0)} className="flex-1 rounded-xl bg-stone-200 px-2 py-1.5 text-xs font-medium text-stone-700 disabled:opacity-50">ביטול</button>
              </div>
            </div>
          )}
          {runStep === 2 && (
            <div className="flex flex-col gap-1">
              <p className="m-0 text-[11px] text-emerald-900">אישור סופי. ליצור את השיבוץ?</p>
              <div className="flex gap-2">
                <button type="button" disabled={pending} onClick={() => { void createSchedule() }} className="flex-1 rounded-xl bg-emerald-600 px-2 py-1.5 text-xs font-medium text-white disabled:opacity-50">{pending ? 'יוצר...' : 'יצירה'}</button>
                <button type="button" disabled={pending} onClick={() => setRunStep(0)} className="flex-1 rounded-xl bg-stone-200 px-2 py-1.5 text-xs font-medium text-stone-700 disabled:opacity-50">ביטול</button>
              </div>
            </div>
          )}
          {deleteStep === 1 && (
            <div className="flex gap-2">
              <button type="button" disabled={pending} onClick={() => { void clearSchedule() }} className="flex-1 rounded-xl bg-red-600 px-2 py-1.5 text-xs font-medium text-white disabled:opacity-50">{pending ? 'מוחק...' : 'אישור מחיקה'}</button>
              <button type="button" disabled={pending} onClick={() => setDeleteStep(0)} className="flex-1 rounded-xl bg-stone-200 px-2 py-1.5 text-xs font-medium text-stone-700 disabled:opacity-50">ביטול</button>
            </div>
          )}
          {notice && <p className={`m-0 text-[11px] font-medium ${notice.tone === 'error' ? 'text-red-700' : 'text-emerald-800'}`}>{notice.text}</p>}
          <div className="grid grid-cols-6 items-start">
          {ACTIONS.map((item) => {
            const enabled = item.kind === 'slot' ? selectedSlot !== null : !pending
            const selectedAction = item.kind === 'export'
              ? exportPhase !== 'idle'
              : item.kind === 'run'
                ? runStep > 0
                : item.kind === 'clear'
                  ? deleteStep > 0
                  : action === item.key
            const label = item.kind === 'export'
              ? exportPhase === 'downloading' ? 'מוריד' : exportPhase === 'done' ? 'בוצע' : item.label
              : item.kind === 'run' && pending ? 'יוצר...'
                : item.kind === 'clear' && pending ? 'מוחק...'
                  : item.label
            const icon = item.kind !== 'export'
              ? item.icon
              : exportPhase === 'done'
                ? faCheck
                : exportPhase === 'downloading'
                  ? faDownload
                  : item.icon
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={selectedAction}
                aria-busy={item.kind === 'export' && exportPhase === 'downloading'}
                disabled={!enabled}
                onClick={() => {
                  if (item.kind === 'export') {
                    setAction(null)
                    startExport()
                    return
                  }
                  if (item.kind === 'run') {
                    setDeleteStep(0)
                    setNotice(null)
                    setRunStep(1)
                    return
                  }
                  if (item.kind === 'clear') {
                    setRunStep(0)
                    setNotice(null)
                    setDeleteStep(1)
                    return
                  }
                  setAction((current) => current === item.key ? null : item.key)
                }}
                className={`flex flex-col items-center justify-start gap-0.5 px-0.5 text-[9px] font-medium leading-tight ${enabled ? item.kind === 'clear' ? 'text-red-700' : 'text-emerald-900' : 'text-emerald-900/35'}`}
              >
                <span className={`flex size-5 shrink-0 items-center justify-center rounded-lg text-[10px] ${selectedAction ? item.kind === 'clear' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white' : ''}`}>
                  <FontAwesomeIcon icon={icon} />
                </span>
                <span className="flex h-6 items-start justify-center">{label}</span>
              </button>
            )
          })}
          </div>
        </div>
      </aside>

      <SectionMain dense>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <button
          type="button"
          aria-label="חודש קודם"
          onClick={() => setMonthOffset((current) => current - 1)}
          className="flex size-7 items-center justify-center rounded-full text-emerald-800 hover:bg-emerald-50"
        >
          <FontAwesomeIcon icon={faChevronRight} />
        </button>
        <p className="m-0 text-center text-sm font-medium text-emerald-800">{monthLabel}</p>
        <button
          type="button"
          aria-label="חודש הבא"
          onClick={() => setMonthOffset((current) => current + 1)}
          className="flex size-7 items-center justify-center rounded-full text-emerald-800 hover:bg-emerald-50"
        >
          <FontAwesomeIcon icon={faChevronLeft} />
        </button>
      </div>

      <div className="grid shrink-0 grid-cols-7 gap-0.5 text-center text-[10px] font-medium text-emerald-800">
        {DAY_LABELS.map((label) => <span key={label}>{label}</span>)}
      </div>

      <div className="grid shrink-0 grid-cols-7 gap-0.5">
        {cells.map((date, index) => {
          if (!date) return <div key={`empty-${index}`} />
          const key = dateKey(date)
          const daySlots = slots
            .filter((slot) => slot.day === key)
            .sort((left, right) => left.startHour.localeCompare(right.startHour))
          const preview = daySlots.slice(0, 2)
          const extra = daySlots.length - preview.length
          const finished = key < todayKey
          return (
            <button
              key={key}
              type="button"
              aria-pressed={selectedDay === key}
              onClick={() => chooseDay(key)}
              className={`flex min-h-9 flex-col items-center gap-0.5 rounded-lg border px-0.5 py-0.5 ${
                daySlots.length === 0
                  ? 'border-stone-200 bg-white'
                  : finished
                    ? 'border-stone-200 bg-stone-100'
                    : 'border-emerald-100 bg-emerald-50'
              } ${finished ? 'text-stone-400' : 'text-emerald-950'} ${key === todayKey ? 'ring-2 ring-emerald-500' : ''} ${selectedDay === key ? 'ring-2 ring-emerald-950' : ''}`}
            >
              <span className="text-[11px] font-semibold leading-none">{date.getDate()}</span>
              {preview.map((slot) => (
                <span key={`${slot.startHour}-${slot.jobName}`} className="w-full truncate text-[9px] leading-tight">
                  {slot.startHour}
                </span>
              ))}
              {extra > 0 && <span className="text-[9px] leading-tight">+{extra}</span>}
            </button>
          )
        })}
      </div>

      </div>
      </SectionMain>

      {selectedDay && (
        <SectionMain fill={false}>
          <div className="max-h-36 overflow-y-auto overscroll-contain">
            <DayColumn day={selectedDay} slots={selected} selectedKey={selectedSlot} onSelect={chooseSlot} />
          </div>
        </SectionMain>
      )}
    </div>
  )
}
