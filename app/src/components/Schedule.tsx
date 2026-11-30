import { useState, useEffect } from 'react'
import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { getSchedule } from '../../services/scheduleService.tsx'
import { type ScheduleData, type ScheduleSlot } from '@shared/systemTypes.tsx'
import { useUser } from '../contexts/userContext.tsx'

const DAY_LABELS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']

function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function startOfToday(): Date {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

function weekOf(anchor: Date): Date[] {
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())
  start.setDate(start.getDate() - start.getDay())
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    return date
  })
}

function slotKey(slot: ScheduleSlot): string {
  return `${slot.day}-${slot.startHour}-${slot.endHour}-${slot.jobName}`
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

function WeekCalendar({ slots }: { slots: ScheduleSlot[] }) {
  const today = startOfToday()
  const todayKey = dateKey(today)
  const [weekOffset, setWeekOffset] = useState(0)
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const anchor = new Date(today)
  anchor.setDate(today.getDate() + weekOffset * 7)
  const days = weekOf(anchor)
  const visible = slots.filter((slot) => days.some((date) => dateKey(date) === slot.day))
  const selectedSlots = visible
    .filter((slot) => slot.day === selectedDay)
    .sort((left, right) => left.startHour.localeCompare(right.startHour))
  const finishedCount = slots.filter((slot) => slot.done).length

  const changeWeek = (next: number) => {
    setSelectedDay(null)
    setWeekOffset(next)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="שבוע קודם"
          onClick={() => changeWeek(weekOffset - 1)}
          className="flex size-9 items-center justify-center rounded-full text-emerald-800 hover:bg-emerald-50"
        >
          <FontAwesomeIcon icon={faChevronRight} />
        </button>
        <p className="m-0 text-center text-sm font-medium text-emerald-800" dir="ltr">
          {days[0].getDate()}.{days[0].getMonth() + 1}–{days[6].getDate()}.{days[6].getMonth() + 1}
        </p>
        <button
          type="button"
          aria-label="שבוע הבא"
          onClick={() => changeWeek(weekOffset + 1)}
          className="flex size-9 items-center justify-center rounded-full text-emerald-800 hover:bg-emerald-50"
        >
          <FontAwesomeIcon icon={faChevronLeft} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((date) => {
          const key = dateKey(date)
          const finished = key < todayKey
          const assignments = visible
            .filter((slot) => slot.day === key)
            .sort((left, right) => left.startHour.localeCompare(right.startHour))
          const empty = assignments.length === 0
          return (
            <button
              key={key}
              type="button"
              aria-pressed={selectedDay === key}
              onClick={() => setSelectedDay(key)}
              className={`flex min-h-24 flex-col items-center gap-1 rounded-2xl border px-0.5 py-2 ${
                empty
                  ? 'border-stone-200 bg-white'
                  : finished
                    ? 'border-stone-200 bg-stone-100'
                    : 'border-emerald-100 bg-emerald-50'
              } ${finished ? 'text-stone-400' : 'text-emerald-950'} ${key === todayKey ? 'ring-2 ring-emerald-500' : ''} ${selectedDay === key ? 'ring-2 ring-emerald-950' : ''}`}
            >
              <span className="text-[10px] font-medium">{DAY_LABELS[date.getDay()]}</span>
              <span className={`text-sm font-semibold ${finished ? 'text-stone-400' : ''}`}>{date.getDate()}</span>
              <div className="flex w-full flex-col gap-1">
                {assignments.map((slot) => {
                  const past = finished || slot.done
                  return (
                    <span
                      key={slotKey(slot)}
                      dir="ltr"
                      className={`rounded-lg px-0.5 py-1 text-[10px] font-medium leading-tight ${
                        past ? 'bg-stone-200 text-stone-500' : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {slot.startHour}
                    </span>
                  )
                })}
              </div>
            </button>
          )
        })}
      </div>
      {selectedDay && (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-sm font-medium text-emerald-950">{hebrewDate(selectedDay)}</p>
          {selectedSlots.length === 0 ? (
            <p className="m-0 text-sm text-emerald-800">אין שיבוצים</p>
          ) : (
            selectedSlots.map((slot) => (
              <article
                key={slotKey(slot)}
                className={`flex flex-col gap-1 rounded-2xl border px-3 py-3 text-start ${
                  slot.done || slot.day < todayKey
                    ? 'border-stone-200 bg-stone-100 text-stone-500'
                    : 'border-emerald-100 bg-emerald-50/70 text-emerald-950'
                }`}
              >
                <p className="m-0 font-medium">{slot.jobName || 'שיבוץ'}</p>
                <p className="m-0 text-sm">{slot.memberName || 'ללא משתמש'}</p>
                <p className="m-0 text-sm" dir="ltr">{slot.startHour}–{slot.endHour}</p>
                <p className="m-0 text-sm">{slot.done ? 'בוצע' : 'לא בוצע'}</p>
              </article>
            ))
          )}
        </div>
      )}
      <aside className="fixed inset-x-0 z-20 mx-auto w-full max-w-lg px-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-3 rounded-2xl border border-emerald-100 bg-white px-2 py-2 text-center shadow-lg shadow-emerald-900/5">
          <div>
            <p className="m-0 text-lg font-semibold text-emerald-950">{slots.length}</p>
            <p className="m-0 text-[11px] text-emerald-800">שיבוצים</p>
          </div>
          <div>
            <p className="m-0 text-lg font-semibold text-emerald-950">{finishedCount}</p>
            <p className="m-0 text-[11px] text-emerald-800">הסתיימו</p>
          </div>
          <div>
            <p className="m-0 text-lg font-semibold text-emerald-950">{slots.length - finishedCount}</p>
            <p className="m-0 text-[11px] text-emerald-800">נותרו</p>
          </div>
        </div>
      </aside>
    </div>
  )
}

// Schedule component
const Schedule = ({ isCalendar = false }: { isCalendar?: boolean }) => {
  const { user } = useUser()
  const [schedule, setSchedule] = useState<ScheduleData | null>(null)

  useEffect(() => {
    let active = true

    // Get the schedule from the API
    void getSchedule().then((cached) => {
      if (!active || !cached) return
      setSchedule(cached)
    })
    return () => {
      active = false
    }
  }, [])

  const mine = (schedule?.slots ?? []).filter((slot) => {
    if (!user) return false
    if (slot.memberId) return slot.memberId === user.uId
    return slot.memberName === user.name
  })

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {isCalendar ? (
        schedule ? <WeekCalendar slots={mine} /> : <p className="m-0 text-sm text-emerald-800">טוען שיבוץ...</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {schedule?.slots.map((slot) => (
            <li key={`${slot.jobName}-${slot.day}-${slot.startHour}`}>
              <p className="font-semibold text-emerald-950">{slot.jobName}</p>
              <p className="mt-1 text-sm text-emerald-800">{slot.day}</p>
              <p className="mt-1 text-sm text-emerald-800">
                <span dir="ltr">{slot.startHour}–{slot.endHour}</span>
              </p>
              <p className="mt-1 text-sm text-emerald-900">{slot.memberName}</p>
              {slot.memberName && (
                <p className="mt-1 text-sm text-emerald-900">{slot.done ? 'בוצע' : 'לא בוצע'}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default Schedule