import { useEffect, useRef, useState } from 'react'
import { faCalendarPlus, faCalendarXmark, faCheck, faChevronLeft, faChevronRight, faDownload, faFileExport, faPen, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { listJobs } from '../../services/jobService.tsx'
import { changeAssignment, createAssignment, deleteAssignment, deleteSchedule, getSchedule, runSchedule } from '../../services/scheduleService.tsx'
import { listUsers } from '../../services/userService.tsx'
import { scheduledDays, type MissionRecord, type ScheduleOpening, type ScheduleSlot, type UserData } from '@shared/systemTypes.tsx'
import { useBarActions, type BarAction } from './ActionBar.tsx'
import { PopupComponent } from './PopupComponent.tsx'

const DAY_LABELS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']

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
  return slot.id || `${slot.jobId ?? slot.jobName}-${slot.day}-${slot.startHour}-${slot.memberId ?? slot.memberName ?? ''}`
}

type DayCell = {
  key: string
  jobId: string
  jobName: string
  memberName: string
  empty: boolean
  slotId: string | null
}

function dayCells(day: string, slots: ScheduleSlot[], openings: ScheduleOpening[]): DayCell[] {
  const filled: DayCell[] = slots
    .filter((slot) => slot.day === day)
    .map((slot) => ({
      key: slotKey(slot),
      jobId: slot.jobId ?? '',
      jobName: slot.jobName || 'שיבוץ',
      memberName: slot.memberName || 'ללא משתמש',
      empty: false,
      slotId: slot.id ?? null,
    }))
  const empty: DayCell[] = openings
    .filter((opening) => opening.day === day)
    .flatMap((opening) => Array.from({ length: opening.missing }, (_, index) => ({
      key: `empty-${opening.jobId ?? opening.jobName}-${opening.day}-${index}`,
      jobId: opening.jobId ?? '',
      jobName: opening.jobName || 'משימה',
      memberName: 'פנוי',
      empty: true,
      slotId: null,
    })))
  return [...filled, ...empty].sort((left, right) => left.jobName.localeCompare(right.jobName, 'he') || Number(left.empty) - Number(right.empty))
}

export function Assignments() {
  const [slots, setSlots] = useState<ScheduleSlot[] | null>(null)
  const [openings, setOpenings] = useState<ScheduleOpening[]>([])
  const [people, setPeople] = useState<UserData[]>([])
  const [jobs, setJobs] = useState<MissionRecord[]>([])
  const [monthOffset, setMonthOffset] = useState(0)
  const [selectedDay, setSelectedDay] = useState(() => dateKey(startOfToday()))
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null)
  const [editor, setEditor] = useState<'insert' | 'change' | 'delete' | null>(null)
  const [pickedJob, setPickedJob] = useState('')
  const [pickedUser, setPickedUser] = useState('')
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
      setOpenings(schedule?.openings ?? [])
    }).catch(() => {
      if (!active) return
      setSlots([])
      setNotice({ text: 'טעינת השיבוץ נכשלה', tone: 'error' })
    })
    void Promise.all([listUsers(), listJobs()]).then(([roster, catalog]) => {
      if (!active) return
      setPeople(roster)
      setJobs(catalog)
    }).catch(() => {
      if (active) setNotice({ text: 'טעינת המשימות או המשתמשים נכשלה', tone: 'error' })
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => () => {
    if (exportTimer.current !== null) window.clearTimeout(exportTimer.current)
  }, [])

  const chosen = slots?.find((slot) => slotKey(slot) === selectedSlot) ?? null
  const cellsForDay = slots ? dayCells(selectedDay, slots, openings) : []
  const dayJobs = jobs.filter((job) => scheduledDays(job).includes(selectedDay))
  const roster = [...people].sort((left, right) => left.name.localeCompare(right.name, 'he'))
  const chooseDay = (key: string) => {
    if (key === selectedDay) return
    setSelectedSlot(null)
    setSelectedDay(key)
  }
  const chooseSlot = (key: string) => {
    const next = selectedSlot === key ? null : key
    setSelectedSlot(next)
  }
  const applySchedule = (schedule: { slots: ScheduleSlot[], openings?: ScheduleOpening[] } | null) => {
    const next = schedule?.slots ?? []
    setSlots(next)
    setOpenings(schedule?.openings ?? [])
    setSelectedSlot(null)
    setEditor(null)
    return next
  }
  const reload = async () => applySchedule(await getSchedule())
  const closeEditor = () => {
    if (pending) return
    setEditor(null)
    setNotice(null)
  }

  const saveInsert = async () => {
    if (pending || !pickedJob || !pickedUser) return
    setPending(true)
    setNotice(null)
    try {
      applySchedule(await createAssignment(pickedJob, selectedDay, pickedUser))
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'הוספת השיבוץ נכשלה', tone: 'error' })
    } finally {
      setPending(false)
    }
  }

  const saveChange = async () => {
    if (pending || !chosen?.id || !pickedUser) return
    setPending(true)
    setNotice(null)
    try {
      applySchedule(await changeAssignment(chosen.id, pickedUser))
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'שינוי השיבוץ נכשל', tone: 'error' })
    } finally {
      setPending(false)
    }
  }

  const confirmDelete = async () => {
    if (pending || !chosen?.id) return
    setPending(true)
    setNotice(null)
    try {
      applySchedule(await deleteAssignment(chosen.id))
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'מחיקת השיבוץ נכשלה', tone: 'error' })
    } finally {
      setPending(false)
    }
  }

  const showMonthOf = (day: string) => {
    const [year, month] = day.split('-').map(Number)
    if (!year || !month) return
    const now = startOfToday()
    setMonthOffset((year - now.getFullYear()) * 12 + (month - 1 - now.getMonth()))
    setSelectedDay(day)
  }

  const createSchedule = async () => {
    if (pending) return
    setPending(true)
    setNotice(null)
    try {
      const result = await runSchedule()
      const next = await reload()
      const firstDay = [...next].map((slot) => slot.day).sort()[0]
      if (firstDay) showMonthOf(firstDay)
      setRunStep(0)
      setNotice({
        text: result.assignmentCount > 0
          ? `נוצרו ${result.assignmentCount} שיבוצים`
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
    if (pending) return
    setPending(true)
    setNotice(null)
    try {
      await deleteSchedule()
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
      // TODO: Export the schedule to an Excel file
      setExportPhase('done')
    }, 600)
  }

  const actions: BarAction[] = [
    {
      key: 'add',
      label: 'הוספה',
      icon: faPlus,
      tone: 'primary',
      disabled: pending,
      pressed: editor === 'insert',
      onClick: () => {
        setPickedJob('')
        setPickedUser('')
        setNotice(null)
        setEditor('insert')
      },
    },
    {
      key: 'change',
      label: 'שינוי',
      icon: faPen,
      tone: 'muted',
      disabled: pending || selectedSlot === null,
      pressed: editor === 'change',
      onClick: () => {
        setPickedUser(chosen?.memberId ?? '')
        setNotice(null)
        setEditor('change')
      },
    },
    {
      key: 'delete',
      label: 'מחיקה',
      icon: faTrash,
      tone: 'muted',
      disabled: pending || selectedSlot === null,
      pressed: editor === 'delete',
      onClick: () => {
        setNotice(null)
        setEditor('delete')
      },
    },
    {
      key: 'export',
      label: exportPhase === 'downloading' ? 'מוריד' : exportPhase === 'done' ? 'בוצע' : 'ייצוא',
      icon: exportPhase === 'done' ? faCheck : exportPhase === 'downloading' ? faDownload : faFileExport,
      tone: 'primary',
      disabled: pending,
      pressed: exportPhase !== 'idle',
      busy: exportPhase === 'downloading',
      onClick: startExport,
    },
    {
      key: 'run',
      label: pending && runStep > 0 ? 'יוצר...' : 'יצירת שיבוץ',
      icon: faCalendarPlus,
      tone: 'primary',
      disabled: pending,
      pressed: runStep > 0,
      onClick: () => {
        setDeleteStep(0)
        setNotice(null)
        setRunStep(1)
      },
    },
    {
      key: 'clear',
      label: pending && deleteStep > 0 ? 'מוחק...' : 'מחיקת השיבוץ',
      icon: faCalendarXmark,
      tone: 'danger',
      disabled: pending,
      pressed: deleteStep > 0,
      onClick: () => {
        setRunStep(0)
        setNotice(null)
        setDeleteStep(1)
      },
    },
  ]

  const barNotice = (
    <>
      {runStep === 1 && (
        <div className="mb-2 flex flex-col gap-1 px-2 text-center">
          <p className="m-0 text-[11px] text-emerald-900">השיבוץ החדש יחליף שיבוצים שלא בוצעו. להמשיך?</p>
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => setRunStep(2)} className="flex-1 rounded-xl bg-emerald-600 px-2 py-1.5 text-xs font-medium text-white disabled:opacity-50">המשך</button>
            <button type="button" disabled={pending} onClick={() => setRunStep(0)} className="flex-1 rounded-xl bg-stone-200 px-2 py-1.5 text-xs font-medium text-stone-700 disabled:opacity-50">ביטול</button>
          </div>
        </div>
      )}
      {runStep === 2 && (
        <div className="mb-2 flex flex-col gap-1 px-2 text-center">
          <p className="m-0 text-[11px] text-emerald-900">אישור סופי. ליצור את השיבוץ?</p>
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => { void createSchedule() }} className="flex-1 rounded-xl bg-emerald-600 px-2 py-1.5 text-xs font-medium text-white disabled:opacity-50">{pending ? 'יוצר...' : 'יצירה'}</button>
            <button type="button" disabled={pending} onClick={() => setRunStep(0)} className="flex-1 rounded-xl bg-stone-200 px-2 py-1.5 text-xs font-medium text-stone-700 disabled:opacity-50">ביטול</button>
          </div>
        </div>
      )}
      {deleteStep === 1 && (
        <div className="mb-2 flex gap-2 px-2">
          <button type="button" disabled={pending} onClick={() => { void clearSchedule() }} className="flex-1 rounded-xl bg-red-600 px-2 py-1.5 text-xs font-medium text-white disabled:opacity-50">{pending ? 'מוחק...' : 'אישור מחיקה'}</button>
          <button type="button" disabled={pending} onClick={() => setDeleteStep(0)} className="flex-1 rounded-xl bg-stone-200 px-2 py-1.5 text-xs font-medium text-stone-700 disabled:opacity-50">ביטול</button>
        </div>
      )}
      {notice && <p className={`m-0 mb-2 px-2 text-center text-[11px] font-medium ${notice.tone === 'error' ? 'text-red-700' : 'text-emerald-800'}`}>{notice.text}</p>}
    </>
  )
  useBarActions(slots ? actions : [], barNotice, `${runStep}-${deleteStep}-${exportPhase}-${pending}-${editor ?? ''}-${notice?.text ?? ''}`)
  if (!slots) {
    return <p className="m-0 text-sm text-emerald-800">טוען שיבוץ...</p>
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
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
          const count = slots.filter((slot) => slot.day === key).length
          const missing = openings.filter((opening) => opening.day === key).reduce((sum, opening) => sum + opening.missing, 0)
          const total = count + missing
          const finished = key < todayKey
          return (
            <button
              key={key}
              type="button"
              aria-pressed={selectedDay === key}
              onClick={() => chooseDay(key)}
              className={`flex min-h-9 flex-col items-center justify-center gap-0.5 rounded-lg border px-0.5 py-0.5 ${
                missing > 0
                  ? 'border-blue-200 bg-blue-50'
                  : total === 0
                    ? 'border-stone-200 bg-white'
                    : finished
                      ? 'border-stone-200 bg-stone-100'
                      : 'border-emerald-100 bg-emerald-50'
              } ${finished && missing === 0 ? 'text-stone-400' : 'text-emerald-950'} ${key === todayKey ? 'ring-2 ring-emerald-500' : ''} ${selectedDay === key ? 'ring-2 ring-emerald-950' : ''}`}
            >
              <span className="text-[11px] font-semibold leading-none">{date.getDate()}</span>
              {total > 0 && (
                <span className={`flex size-4 items-center justify-center rounded-full text-[8px] font-semibold leading-none text-white ${missing > 0 ? 'bg-blue-600' : finished ? 'bg-stone-400' : 'bg-emerald-600'}`}>
                  {count > 0 ? count : missing}
                </span>
              )}
            </button>
          )
        })}
      </div>

      </div>

      {selectedDay && (
        <div className="flex max-h-48 shrink-0 flex-col gap-2 overflow-y-auto overscroll-contain border-t border-emerald-100 pt-2">
            <p className="m-0 text-sm font-medium text-emerald-950">{hebrewDate(selectedDay)}</p>
            {cellsForDay.length === 0 ? (
              <p className="m-0 text-sm text-emerald-800">אין שיבוצים</p>
            ) : (
              <div className="grid grid-cols-6 gap-1">
                {cellsForDay.map((cell) => {
                  const selected = !cell.empty && selectedSlot === cell.key
                  return (
                    <button
                      key={cell.key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        if (cell.empty) {
                          setPickedJob(cell.jobId)
                          setPickedUser('')
                          setNotice(null)
                          setEditor('insert')
                          return
                        }
                        chooseSlot(cell.key)
                      }}
                      className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 py-1 text-center text-[8px] leading-tight ${
                        cell.empty
                          ? 'border-blue-200 bg-blue-50 text-blue-800'
                          : selected
                            ? 'border-emerald-300 bg-emerald-100 text-emerald-950'
                            : 'border-emerald-100 bg-emerald-50/70 text-emerald-950'
                      }`}
                    >
                      <span className="line-clamp-2 font-medium">{cell.jobName}</span>
                      <span className="w-full truncate">{cell.memberName}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
      )}

      {editor === 'insert' && (
        <PopupComponent title="הוספה" onClose={closeEditor}>
          <h2 className="m-0 text-base font-semibold text-emerald-950">הוספה</h2>
          <p className="m-0 text-sm text-emerald-800">{hebrewDate(selectedDay)}</p>
          <div className="flex flex-col gap-2">
            <p className="m-0 text-sm font-medium text-emerald-900">משימה</p>
            <div className="flex flex-col gap-1">
              {dayJobs.length === 0 ? (
                <p className="m-0 text-sm text-emerald-800">אין משימות ביום זה</p>
              ) : dayJobs.map((job) => (
                <button
                  key={job.id}
                  type="button"
                  aria-pressed={pickedJob === job.id}
                  onClick={() => setPickedJob(job.id)}
                  className={`rounded-2xl border px-3 py-2 text-start text-sm ${pickedJob === job.id ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-emerald-200 text-emerald-950'}`}
                >
                  {job.name}
                  <span className="mt-1 block text-xs" dir="ltr">{job.startHour}–{job.endHour}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <p className="m-0 text-sm font-medium text-emerald-900">משתמש</p>
            <div className="flex flex-col gap-1">
              {roster.map((person) => (
                <button
                  key={person.uId}
                  type="button"
                  aria-pressed={pickedUser === person.uId}
                  onClick={() => setPickedUser(person.uId)}
                  className={`rounded-2xl border px-3 py-2 text-start text-sm ${pickedUser === person.uId ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-emerald-200 text-emerald-950'}`}
                >
                  {person.name}
                </button>
              ))}
            </div>
          </div>
          {notice && <p className={`m-0 text-sm font-medium ${notice.tone === 'error' ? 'text-red-700' : 'text-emerald-800'}`}>{notice.text}</p>}
          <button type="button" disabled={pending || !pickedJob || !pickedUser} onClick={() => { void saveInsert() }} className="rounded-2xl bg-emerald-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
            {pending ? 'מוסיף...' : 'הוספה'}
          </button>
        </PopupComponent>
      )}

      {editor === 'change' && chosen && (
        <PopupComponent title="שינוי" onClose={closeEditor}>
          <h2 className="m-0 text-base font-semibold text-emerald-950">שינוי</h2>
          <p className="m-0 text-sm text-emerald-950">{chosen.jobName || 'שיבוץ'}</p>
          <p className="m-0 text-sm text-emerald-800">{hebrewDate(chosen.day)}</p>
          <p className="m-0 text-sm text-emerald-800" dir="ltr">{chosen.startHour}–{chosen.endHour}</p>
          <div className="flex flex-col gap-1">
            {roster.map((person) => (
              <button
                key={person.uId}
                type="button"
                aria-pressed={pickedUser === person.uId}
                onClick={() => setPickedUser(person.uId)}
                className={`rounded-2xl border px-3 py-2 text-start text-sm ${pickedUser === person.uId ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-emerald-200 text-emerald-950'}`}
              >
                {person.name}
              </button>
            ))}
          </div>
          {notice && <p className={`m-0 text-sm font-medium ${notice.tone === 'error' ? 'text-red-700' : 'text-emerald-800'}`}>{notice.text}</p>}
          <button type="button" disabled={pending || !pickedUser || !chosen.id} onClick={() => { void saveChange() }} className="rounded-2xl bg-emerald-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
            {pending ? 'שומר...' : 'שמירה'}
          </button>
        </PopupComponent>
      )}

      {editor === 'delete' && chosen && (
        <PopupComponent title="מחיקה" onClose={closeEditor}>
          <h2 className="m-0 text-base font-semibold text-emerald-950">מחיקה</h2>
          <p className="m-0 text-sm text-emerald-900">למחוק את השיבוץ של {chosen.memberName || 'המשתמש'} במשימה {chosen.jobName || 'שיבוץ'}?</p>
          <div className="flex gap-2">
            <button type="button" disabled={pending || !chosen.id} onClick={() => { void confirmDelete() }} className="flex-1 rounded-2xl bg-red-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">{pending ? 'מוחק...' : 'אישור מחיקה'}</button>
            <button type="button" disabled={pending} onClick={closeEditor} className="flex-1 rounded-2xl bg-stone-200 px-3 py-2 text-sm font-medium text-stone-700 disabled:opacity-50">ביטול</button>
          </div>
          {notice && <p className={`m-0 text-sm font-medium ${notice.tone === 'error' ? 'text-red-700' : 'text-emerald-800'}`}>{notice.text}</p>}
        </PopupComponent>
      )}
    </div>
  )
}
