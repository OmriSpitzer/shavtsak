import { useEffect, useRef, useState, type ReactNode } from 'react'
import { faCalendarPlus, faCalendarXmark, faCheck, faChevronLeft, faChevronRight, faDownload, faFileExport, faPen, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { listJobs } from '../../services/jobService.tsx'
import { changeAssignment, createAssignment, deleteAssignment, deleteSchedule, getSchedule, runSchedule } from '../../services/scheduleService.tsx'
import { listUsers } from '../../services/userService.tsx'
import { exportAssignmentsExcel } from '@shared/excelFuncs.ts'
import { scheduledDays, WEEKDAY_LABELS, type MissionRecord, type ScheduleSlot, type UserData } from '@shared/systemTypes.tsx'
import { useBarActions, type BarAction } from './ActionBar.tsx'
import { PopupComponent } from './PopupComponent.tsx'

const WINDOW_DAYS = 2
const DAY_MINUTES = 24 * 60
const WINDOW_MINUTES = WINDOW_DAYS * DAY_MINUTES
const LANE_HEIGHT = 56
const LANE_GAP = 14
const BAR_GAP = 6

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

function shiftDate(day: string, amount: number): string {
  const [year, month, date] = day.split('-').map(Number)
  if (!year || !month || !date) return day
  return dateKey(new Date(year, month - 1, date + amount))
}

function dayDistance(day: string, start: string): number {
  const [year, month, date] = day.split('-').map(Number)
  const [startYear, startMonth, startDate] = start.split('-').map(Number)
  if (!year || !month || !date || !startYear || !startMonth || !startDate) return 0
  const from = Date.UTC(startYear, startMonth - 1, startDate)
  const to = Date.UTC(year, month - 1, date)
  return Math.round((to - from) / 86_400_000)
}

function clockMinutes(hour: string): number {
  const [h, m] = hour.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0
  return h * 60 + m
}

function shortDate(day: string): string {
  const [, month, date] = day.split('-')
  if (!month || !date) return day
  return `${Number(date)}.${Number(month)}`
}

function dayLabel(day: string, today: string): string {
  const distance = dayDistance(day, today)
  if (distance === 0) return 'היום'
  if (distance === 1) return 'מחר'
  if (distance === -1) return 'אתמול'
  if (distance === 2) return 'מחרתיים'
  return shortDate(day)
}

function barKeyFor(mission: MissionRecord, day: string): string {
  if (scheduledDays(mission).includes(day)) return `${mission.id}-${day}`
  return `${mission.id}-${shiftDate(day, -1)}`
}

type MissionBar = {
  key: string
  mission: MissionRecord
  day: string
  start: number
  end: number
  lane: number
}

function missionBars(missions: MissionRecord[], windowStart: string): MissionBar[] {
  const raw: Omit<MissionBar, 'lane'>[] = []
  for (const mission of missions) {
    for (const day of scheduledDays(mission)) {
      const offset = dayDistance(day, windowStart)
      if (offset < -1 || offset >= WINDOW_DAYS) continue
      const startClock = clockMinutes(mission.startHour)
      const endClock = clockMinutes(mission.endHour)
      if (offset === -1 && endClock > startClock) continue
      let start = offset * DAY_MINUTES + startClock
      let end = offset * DAY_MINUTES + endClock
      if (end <= start) end += DAY_MINUTES
      start = Math.max(0, start)
      end = Math.min(WINDOW_MINUTES, end)
      if (end <= start) continue
      raw.push({ key: `${mission.id}-${day}`, mission, day, start, end })
    }
  }
  raw.sort((left, right) => left.start - right.start || left.end - right.end || left.mission.name.localeCompare(right.mission.name, 'he'))
  const laneEnds: number[] = []
  return raw.map((bar) => {
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= bar.start)
    if (lane < 0) {
      lane = laneEnds.length
      laneEnds.push(bar.end)
    } else {
      laneEnds[lane] = bar.end
    }
    return { ...bar, lane }
  })
}

function missionsOnDay(day: string, missions: MissionRecord[]): MissionRecord[] {
  const previous = shiftDate(day, -1)
  return missions
    .filter((mission) => {
      const days = scheduledDays(mission)
      if (days.includes(day)) return true
      const start = clockMinutes(mission.startHour)
      const end = clockMinutes(mission.endHour)
      return end <= start && days.includes(previous)
    })
    .sort((left, right) => {
      const leftDays = scheduledDays(left)
      const rightDays = scheduledDays(right)
      const leftStart = leftDays.includes(day) ? clockMinutes(left.startHour) : 0
      const rightStart = rightDays.includes(day) ? clockMinutes(right.startHour) : 0
      return leftStart - rightStart || left.name.localeCompare(right.name, 'he')
    })
}

function missionByBarKey(missions: MissionRecord[], key: string | null): { mission: MissionRecord, day: string } | null {
  if (!key) return null
  for (const mission of missions) {
    for (const day of scheduledDays(mission)) {
      if (`${mission.id}-${day}` === key) return { mission, day }
    }
  }
  return null
}

function barFrame(bar: MissionBar): { left: string, width: string, top: number, height: number } {
  return {
    left: `calc(${(bar.start / WINDOW_MINUTES) * 100}% + ${BAR_GAP}px)`,
    width: `max(4px, calc(${((bar.end - bar.start) / WINDOW_MINUTES) * 100}% - ${BAR_GAP * 2}px))`,
    top: bar.lane * LANE_HEIGHT + 14,
    height: LANE_HEIGHT - LANE_GAP,
  }
}

function slotKey(slot: ScheduleSlot): string {
  return slot.id || `${slot.jobId ?? slot.jobName}-${slot.day}-${slot.startHour}-${slot.memberId ?? slot.memberName ?? ''}`
}

function missionSlots(mission: MissionRecord, day: string, slots: ScheduleSlot[]): ScheduleSlot[] {
  const startDay = scheduledDays(mission).includes(day) ? day : shiftDate(day, -1)
  return slots.filter((slot) => slot.day === startDay && (slot.jobId === mission.id || slot.jobName === mission.name))
}

function hasAssignment(assigned: ScheduleSlot[]): boolean {
  return assigned.some((slot) => Boolean(slot.memberId || slot.memberName))
}

function missionTone(filled: boolean, selected: boolean): string {
  if (filled) return selected ? 'bg-emerald-600 text-white' : 'bg-emerald-200 text-emerald-900'
  return selected ? 'bg-red-600 text-white' : 'bg-red-200 text-red-900'
}

function missionStartDay(mission: MissionRecord, day: string): string {
  return scheduledDays(mission).includes(day) ? day : shiftDate(day, -1)
}

function choiceClass(selected: boolean): string {
  return `shrink-0 rounded-2xl border px-3 py-2 text-start text-sm ${selected ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-emerald-200 text-emerald-950'}`
}

function ChoiceList({ label, children }: { label: string, children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <p className="m-0 text-sm font-medium text-emerald-900">{label}</p>
      <div className="flex max-h-[min(11rem,22dvh)] flex-col gap-1 overflow-y-auto overscroll-contain">
        {children}
      </div>
    </div>
  )
}

export function Assignments() {
  const [slots, setSlots] = useState<ScheduleSlot[] | null>(null)
  const [people, setPeople] = useState<UserData[]>([])
  const [jobs, setJobs] = useState<MissionRecord[]>([])
  const [now, setNow] = useState(() => new Date())
  const [windowOffset, setWindowOffset] = useState(0)
  const [selectedDay, setSelectedDay] = useState(() => dateKey(startOfToday()))
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null)
  const [editor, setEditor] = useState<'insert' | 'change' | 'delete' | null>(null)
  const [pickedJob, setPickedJob] = useState('')
  const [pickedUser, setPickedUser] = useState('')
  const [exportPhase, setExportPhase] = useState<ExportPhase>('idle')
  const [deleteStep, setDeleteStep] = useState<0 | 1>(0)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<{ text: string, tone: 'ok' | 'error' } | null>(null)
  const exportLock = useRef(false)
  const exportTimer = useRef<number | null>(null)
  const today = startOfToday()
  const todayKey = dateKey(today)
  const windowStart = shiftDate(todayKey, windowOffset)
  const windowDays = [0, 1].map((offset) => shiftDate(windowStart, offset))
  const bars = missionBars(jobs, windowStart)
  const laneCount = bars.reduce((count, bar) => Math.max(count, bar.lane + 1), 0)
  const nowMinutes = dayDistance(dateKey(now), windowStart) * DAY_MINUTES + now.getHours() * 60 + now.getMinutes()
  const nowInWindow = nowMinutes >= 0 && nowMinutes <= WINDOW_MINUTES

  useEffect(() => {
    let active = true
    void getSchedule().then((schedule) => {
      if (!active) return
      setSlots(schedule?.slots ?? [])
    }).catch(() => {
      if (!active) return
      setSlots([])
      setNotice({ text: 'טעינת השיבוץ נכשלה', tone: 'error' })
    })
    void Promise.all([listUsers(), listJobs()]).then(([directory, catalog]) => {
      if (!active) return
      setPeople(directory.users)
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

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const selectedMission = missionByBarKey(jobs, expandedKey)
  const missionAssignments = selectedMission ? missionSlots(selectedMission.mission, selectedMission.day, slots ?? []) : []
  const chosen = missionAssignments.find((slot) => slotKey(slot) === selectedSlot)
    ?? (missionAssignments.length === 1 ? missionAssignments[0] : null)
  const dayMissions = missionsOnDay(selectedDay, jobs)
  const roster = [...people].sort((left, right) => left.name.localeCompare(right.name, 'he'))
  const openDay = (key: string) => {
    setSelectedDay(key)
    setExpandedKey(null)
  }
  const openMission = (mission: MissionRecord, day: string) => {
    const key = barKeyFor(mission, day)
    setSelectedDay(day)
    setExpandedKey((current) => current === key ? null : key)
  }
  const shiftWindow = (amount: number) => {
    const next = windowOffset + amount
    const start = shiftDate(todayKey, next)
    const visible = [start, shiftDate(start, 1)]
    setWindowOffset(next)
    if (!visible.includes(selectedDay)) {
      setSelectedDay(start)
      setExpandedKey(null)
    }
  }
  const chooseSlot = (key: string) => {
    const next = selectedSlot === key ? null : key
    setSelectedSlot(next)
  }
  const applySchedule = (schedule: { slots: ScheduleSlot[] } | null) => {
    const next = schedule?.slots ?? []
    setSlots(next)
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
    const mission = dayMissions.find((item) => item.id === pickedJob)
    if (pending || !mission || !pickedUser) return
    setPending(true)
    setNotice(null)
    try {
      applySchedule(await createAssignment(mission.id, missionStartDay(mission, selectedDay), pickedUser))
      setNotice({ text: 'השיבוץ נוסף', tone: 'ok' })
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
      setNotice({ text: 'השיבוץ עודכן', tone: 'ok' })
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
      setNotice({ text: 'השיבוץ נמחק', tone: 'ok' })
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'מחיקת השיבוץ נכשלה', tone: 'error' })
    } finally {
      setPending(false)
    }
  }

  const createSchedule = async () => {
    if (pending) return
    setPending(true)
    setNotice(null)
    try {
      const result = await runSchedule()
      await reload()
      if (result.day) {
        const distance = dayDistance(result.day, todayKey)
        setWindowOffset((current) => {
          if (distance < current) return distance
          if (distance > current + WINDOW_DAYS - 1) return distance - (WINDOW_DAYS - 1)
          return current
        })
        openDay(result.day)
      }
      setNotice({
        text: result.assignmentCount > 0
          ? `נוצרו ${result.assignmentCount} שיבוצים`
          : 'לא נוצרו שיבוצים חדשים',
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
      applySchedule(await deleteSchedule())
      setDeleteStep(0)
      setNotice({ text: 'השיבוצים של מחר ויומיים אחריו נמחקו', tone: 'ok' })
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'מחיקת השיבוץ נכשלה', tone: 'error' })
    } finally {
      setPending(false)
    }
  }

  const startExport = () => {
    if (exportLock.current || pending) return
    exportLock.current = true
    setNotice(null)
    setDeleteStep(0)
    setExportPhase('downloading')
    void (async () => {
      try {
        const schedule = await getSchedule()
        exportAssignmentsExcel(schedule?.slots ?? [])
        setSlots(schedule?.slots ?? [])
        setExportPhase('done')
        if (exportTimer.current !== null) window.clearTimeout(exportTimer.current)
        exportTimer.current = window.setTimeout(() => {
          exportTimer.current = null
          exportLock.current = false
          setExportPhase('idle')
        }, 900)
      } catch (error) {
        exportLock.current = false
        setExportPhase('idle')
        setNotice({ text: error instanceof Error ? error.message : 'הייצוא נכשל', tone: 'error' })
      }
    })()
  }

  const busy = pending || exportPhase === 'downloading'

  const actions: BarAction[] = [
    {
      key: 'add',
      label: 'הוספה',
      icon: faPlus,
      tone: 'primary',
      disabled: busy,
      pressed: editor === 'insert',
      onClick: () => {
        setDeleteStep(0)
        setPickedJob(selectedMission?.mission.id ?? '')
        setPickedUser('')
        setNotice(null)
        setEditor('insert')
      },
    },
    {
      key: 'change',
      label: 'שינוי',
      icon: faPen,
      tone: selectedMission ? 'primary' : 'muted',
      disabled: busy || selectedMission === null,
      pressed: editor === 'change',
      onClick: () => {
        if (!selectedMission) return
        setDeleteStep(0)
        setPickedUser(chosen?.memberId ?? chosen?.memberName ?? '')
        setNotice(null)
        setEditor('change')
      },
    },
    {
      key: 'delete',
      label: 'מחיקה',
      icon: faTrash,
      tone: selectedMission ? 'danger' : 'muted',
      disabled: busy || selectedMission === null,
      pressed: editor === 'delete',
      onClick: () => {
        if (!selectedMission) return
        setDeleteStep(0)
        setNotice(null)
        setEditor('delete')
      },
    },
    {
      key: 'export',
      label: exportPhase === 'downloading' ? 'מוריד' : exportPhase === 'done' ? 'בוצע' : 'ייצוא',
      icon: exportPhase === 'done' ? faCheck : exportPhase === 'downloading' ? faDownload : faFileExport,
      tone: 'primary',
      disabled: busy,
      pressed: exportPhase !== 'idle',
      busy: exportPhase === 'downloading',
      onClick: () => {
        setEditor(null)
        startExport()
      },
    },
    {
      key: 'run',
      label: 'יצירת שיבוץ',
      icon: faCalendarPlus,
      tone: 'primary',
      disabled: busy,
      onClick: () => {
        setEditor(null)
        setDeleteStep(0)
        setNotice(null)
        void createSchedule()
      },
    },
    {
      key: 'clear',
      label: pending && deleteStep > 0 ? 'מוחק...' : 'מחיקת השיבוץ',
      icon: faCalendarXmark,
      tone: 'danger',
      disabled: busy,
      pressed: deleteStep > 0,
      onClick: () => {
        setEditor(null)
        setNotice(null)
        setDeleteStep(1)
      },
    },
  ]

  const barNotice = (
          <>
            {deleteStep === 1 && (
              <div className="mb-2 flex flex-col gap-2 px-2">
                <p className="m-0 text-center text-[11px] font-medium text-red-700">למחוק את השיבוצים של מחר ויומיים אחריו? היום ומקודם נשארים</p>
                <div className="flex gap-2">
                  <button type="button" disabled={pending} onClick={() => { void clearSchedule() }} className="flex-1 rounded-xl bg-red-600 px-2 py-1.5 text-xs font-medium text-white disabled:opacity-50">{pending ? 'מוחק...' : 'אישור מחיקה'}</button>
                  <button type="button" disabled={pending} onClick={() => setDeleteStep(0)} className="flex-1 rounded-xl bg-stone-200 px-2 py-1.5 text-xs font-medium text-stone-700 disabled:opacity-50">ביטול</button>
                </div>
              </div>
            )}
            {notice && <p className={`m-0 mb-2 px-2 text-center text-[11px] font-medium ${notice.tone === 'error' ? 'text-red-700' : 'text-emerald-800'}`}>{notice.text}</p>}
          </>
  )
  useBarActions(slots ? actions : [], barNotice, `${deleteStep}-${exportPhase}-${pending}-${editor ?? ''}-${expandedKey ?? ''}-${notice?.text ?? ''}`)
  if (!slots) {
    return <p className="m-0 text-sm text-emerald-800">טוען שיבוץ...</p>
  }

  return (
    <div dir="ltr" className="flex min-h-0 flex-1 gap-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="יום קודם"
            onClick={() => shiftWindow(-1)}
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100"
          >
            <FontAwesomeIcon icon={faChevronLeft} />
          </button>
          <div className="grid min-w-0 flex-1 grid-cols-2">
            {windowDays.map((day) => (
              <button
                key={day}
                type="button"
                aria-pressed={selectedDay === day}
                onClick={() => openDay(day)}
                className={`flex flex-col items-center gap-0.5 border-b-2 py-1 ${selectedDay === day ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-stone-400'}`}
              >
                <span className="text-xs font-semibold">{dayLabel(day, todayKey)}</span>
                <span className="text-[10px]">{shortDate(day)}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="יום הבא"
            onClick={() => shiftWindow(1)}
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100"
          >
            <FontAwesomeIcon icon={faChevronRight} />
          </button>
        </div>

        <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="relative min-h-full" style={{ height: Math.max(laneCount * LANE_HEIGHT + 8, 120) }}>
            {Array.from({ length: WINDOW_DAYS * 24 - 1 }, (_, index) => {
              const hour = index + 1
              const dayChange = hour % 24 === 0
              return (
                <span
                  key={hour}
                  aria-hidden
                  className={`pointer-events-none absolute inset-y-0 ${dayChange ? 'z-20 w-0.5 bg-black' : 'z-0 w-px bg-stone-300'}`}
                  style={{ left: `${(hour / (WINDOW_DAYS * 24)) * 100}%` }}
                />
              )
            })}
            {Array.from({ length: WINDOW_DAYS }, (_, dayIndex) => [0, 6, 12, 18].map((hour) => (
              <span
                key={`${dayIndex}-${hour}`}
                aria-hidden
                className="pointer-events-none absolute top-0 z-20 text-[9px] leading-none text-stone-300"
                style={{ left: `calc(${((dayIndex * 24 + hour) / (WINDOW_DAYS * 24)) * 100}% + 2px)` }}
              >
                {String(hour).padStart(2, '0')}
              </span>
            )))}
            {bars.map((bar) => {
              const selected = bar.key === expandedKey
              const filled = hasAssignment(missionSlots(bar.mission, bar.day, slots ?? []))
              return (
                <button
                  key={bar.key}
                  type="button"
                  title={bar.mission.name}
                  aria-pressed={selected}
                  onClick={() => openMission(bar.mission, bar.day)}
                  className={`absolute z-10 flex items-center overflow-hidden rounded-md px-1.5 text-start text-xs font-medium ${missionTone(filled, selected)}`}
                  style={barFrame(bar)}
                >
                  <span className="truncate">{bar.mission.name}</span>
                </button>
              )
            })}
            {nowInWindow && (
              <>
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 z-30 w-0.5 bg-red-600"
                  style={{ left: `${(nowMinutes / WINDOW_MINUTES) * 100}%` }}
                />
                <span
                  className="pointer-events-none absolute z-30 -translate-x-1/2 rounded bg-red-600 px-1 text-[9px] leading-4 text-white"
                  style={{ left: `${(nowMinutes / WINDOW_MINUTES) * 100}%`, top: 12 }}
                >
                  {`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <aside dir="rtl" className="flex w-[36%] min-w-32 max-w-72 shrink-0 flex-col gap-0.5 overflow-y-auto overscroll-contain border-l border-stone-200 pl-2">
        <p className={`m-0 text-xs font-semibold ${selectedDay === todayKey ? 'text-emerald-700' : 'text-stone-400'}`}>{dayLabel(selectedDay, todayKey)} · {shortDate(selectedDay)}</p>
        {dayMissions.length === 0 ? (
          <p className="m-0 text-xs text-stone-400">אין משימות</p>
        ) : dayMissions.map((mission) => {
          const key = barKeyFor(mission, selectedDay)
          const open = expandedKey === key
          const assigned = missionSlots(mission, selectedDay, slots ?? [])
          const filled = hasAssignment(assigned)
          return (
            <div key={mission.id} className="flex flex-col gap-px">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => openMission(mission, selectedDay)}
                className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-start text-xs font-medium ${missionTone(filled, open)}`}
              >
                <span className="truncate">{mission.name}</span>
                <span className="shrink-0 text-[10px] opacity-80" dir="ltr">{mission.startHour}–{mission.endHour}</span>
              </button>
              {open && (
                <div
                  ref={(node) => node?.scrollIntoView({ block: 'nearest' })}
                  className="flex flex-col gap-1 rounded-lg bg-white px-1.5 py-1 text-[10px] leading-none text-stone-600 ring-1 ring-stone-200"
                >
                  <div className="flex flex-wrap items-center gap-1">
                    {([0, 1, 2, 3, 4, 5, 6] as const).map((weekday) => {
                      const active = mission.weekdays.includes(weekday)
                      return (
                        <span
                          key={weekday}
                          className={`flex h-4 min-w-4 items-center justify-center rounded px-0.5 ${active ? 'bg-stone-700 text-white' : 'bg-stone-100 text-stone-300'}`}
                        >
                          {WEEKDAY_LABELS[weekday]}
                        </span>
                      )
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="rounded-full bg-stone-100 px-1.5 py-0.5">נדרשים {mission.requiredMembers}</span>
                    <span className="rounded-full bg-stone-100 px-1.5 py-0.5">{mission.minRank}–{mission.maxRank}</span>
                    <span className="rounded-full bg-stone-100 px-1.5 py-0.5">{mission.requireBreak ? 'הפסקה' : 'בלי הפסקה'}</span>
                    {mission.qualifications.length === 0 ? (
                      <span className="rounded-full bg-stone-100 px-1.5 py-0.5">בלי הכשרה</span>
                    ) : mission.qualifications.map((qualification) => (
                      <span key={qualification} className="rounded-full bg-stone-100 px-1.5 py-0.5">{qualification}</span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {assigned.length === 0 ? (
                      <span className="rounded-full bg-stone-100 px-1.5 py-0.5 text-stone-400">אין משובצים</span>
                    ) : assigned.map((slot) => (
                      <button
                        key={slotKey(slot)}
                        type="button"
                        aria-pressed={selectedSlot === slotKey(slot)}
                        onClick={() => chooseSlot(slotKey(slot))}
                        className={`rounded-full px-1.5 py-0.5 ${selectedSlot === slotKey(slot) ? 'bg-emerald-600 text-white' : 'bg-stone-100 text-stone-600'}`}
                      >
                        {slot.memberName || 'ללא משתמש'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </aside>

      {editor === 'insert' && (
        <PopupComponent title="הוספה" onClose={closeEditor}>
          <div dir="rtl" className="flex flex-col gap-4">
            <h2 className="m-0 text-base font-semibold text-emerald-950">הוספה</h2>
            <p className="m-0 text-sm text-emerald-800">{hebrewDate(selectedDay)}</p>
            <ChoiceList label="משימה">
              {dayMissions.length === 0 ? (
                <p className="m-0 text-sm text-emerald-800">אין משימות ביום זה</p>
              ) : dayMissions.map((job) => (
                <button
                  key={job.id}
                  type="button"
                  aria-pressed={pickedJob === job.id}
                  onClick={() => setPickedJob(job.id)}
                  className={choiceClass(pickedJob === job.id)}
                >
                  {job.name}
                  <span className="mt-1 block text-xs" dir="ltr">{job.startHour}–{job.endHour}</span>
                </button>
              ))}
            </ChoiceList>
            <ChoiceList label="משתמש">
              {roster.length === 0 ? (
                <p className="m-0 text-sm text-emerald-800">אין משתמשים</p>
              ) : roster.map((person) => (
                <button
                  key={person.name}
                  type="button"
                  aria-pressed={pickedUser === person.name}
                  onClick={() => setPickedUser(person.name)}
                  className={choiceClass(pickedUser === person.name)}
                >
                  {person.name}
                </button>
              ))}
            </ChoiceList>
            {notice && <p className={`m-0 text-sm font-medium ${notice.tone === 'error' ? 'text-red-700' : 'text-emerald-800'}`}>{notice.text}</p>}
            <button type="button" disabled={pending || !pickedJob || !pickedUser} onClick={() => { void saveInsert() }} className="rounded-2xl bg-emerald-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
              {pending ? 'מוסיף...' : 'הוספה'}
            </button>
          </div>
        </PopupComponent>
      )}

      {editor === 'change' && selectedMission && (
        <PopupComponent title="שינוי" onClose={closeEditor}>
          <div dir="rtl" className="flex flex-col gap-4">
            <h2 className="m-0 text-base font-semibold text-emerald-950">שינוי</h2>
            <p className="m-0 text-sm text-emerald-800">{hebrewDate(selectedMission.day)}</p>
            <ChoiceList label="משימה">
              {missionAssignments.length === 0 ? (
                <p className="m-0 text-sm text-emerald-800">אין משובצים</p>
              ) : missionAssignments.map((slot) => (
                <button
                  key={slotKey(slot)}
                  type="button"
                  aria-pressed={chosen ? slotKey(chosen) === slotKey(slot) : false}
                  onClick={() => {
                    setSelectedSlot(slotKey(slot))
                    setPickedUser(slot.memberId ?? '')
                  }}
                  className={choiceClass(Boolean(chosen && slotKey(chosen) === slotKey(slot)))}
                >
                  {selectedMission.mission.name}
                  <span className="mt-1 block text-xs">{slot.memberName || 'ללא משתמש'}</span>
                  <span className="mt-1 block text-xs" dir="ltr">{slot.startHour}–{slot.endHour}</span>
                </button>
              ))}
            </ChoiceList>
            <ChoiceList label="משתמש">
              {roster.length === 0 ? (
                <p className="m-0 text-sm text-emerald-800">אין משתמשים</p>
              ) : roster.map((person) => (
                <button
                  key={person.name}
                  type="button"
                  aria-pressed={pickedUser === person.name}
                  onClick={() => setPickedUser(person.name)}
                  className={choiceClass(pickedUser === person.name)}
                >
                  {person.name}
                </button>
              ))}
            </ChoiceList>
            {notice && <p className={`m-0 text-sm font-medium ${notice.tone === 'error' ? 'text-red-700' : 'text-emerald-800'}`}>{notice.text}</p>}
            <button type="button" disabled={pending || !pickedUser || !chosen?.id} onClick={() => { void saveChange() }} className="rounded-2xl bg-emerald-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
              {pending ? 'שומר...' : 'שמירה'}
            </button>
          </div>
        </PopupComponent>
      )}

      {editor === 'delete' && selectedMission && (
        <PopupComponent title="מחיקה" onClose={closeEditor}>
          <div dir="rtl" className="flex flex-col gap-4">
            <h2 className="m-0 text-base font-semibold text-emerald-950">מחיקה</h2>
            {missionAssignments.length === 0 ? (
              <p className="m-0 text-sm text-emerald-800">אין משובצים</p>
            ) : !chosen ? (
              <ChoiceList label="שיבוץ">
                {missionAssignments.map((slot) => (
                  <button
                    key={slotKey(slot)}
                    type="button"
                    onClick={() => setSelectedSlot(slotKey(slot))}
                    className={choiceClass(false)}
                  >
                    {slot.memberName || 'ללא משתמש'}
                  </button>
                ))}
              </ChoiceList>
            ) : (
              <>
                <p className="m-0 text-sm text-emerald-900">למחוק את השיבוץ של {chosen.memberName || 'המשתמש'} במשימה {selectedMission.mission.name}?</p>
                <div className="flex gap-2">
                  <button type="button" disabled={pending || !chosen.id} onClick={() => { void confirmDelete() }} className="flex-1 rounded-2xl bg-red-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">{pending ? 'מוחק...' : 'אישור מחיקה'}</button>
                  <button type="button" disabled={pending} onClick={closeEditor} className="flex-1 rounded-2xl bg-stone-200 px-3 py-2 text-sm font-medium text-stone-700 disabled:opacity-50">ביטול</button>
                </div>
              </>
            )}
            {notice && <p className={`m-0 text-sm font-medium ${notice.tone === 'error' ? 'text-red-700' : 'text-emerald-800'}`}>{notice.text}</p>}
          </div>
        </PopupComponent>
      )}
    </div>
  )
}
