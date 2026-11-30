import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  type DayCounts,
  type ManagedUser,
  type ScheduleOpening,
  type ScheduleSlot,
} from '@shared/systemTypes.tsx'
import { getSchedule } from '../../services/scheduleService.tsx'
import { listUsers, myDayCounts } from '../../services/userService.tsx'
import { useUser } from '../contexts/userContext.tsx'

function hebrewDate(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  if (!year || !month || !date) return day
  return new Date(year, month - 1, date).toLocaleDateString('he-IL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

function belongsTo(slot: ScheduleSlot, uId: string, name: string): boolean {
  if (slot.memberId) return slot.memberId === uId
  return slot.memberName === name
}

type PersonalNumbers = DayCounts & {
  jobCount: number
  mean: number
}

function assignmentStats(
  uId: string,
  name: string,
  slots: ScheduleSlot[],
  cohort: { uId: string, name: string }[],
): { jobCount: number, mean: number } {
  const jobCount = slots.filter((slot) => belongsTo(slot, uId, name)).length
  const counts = cohort.map((person) => slots.filter((slot) => belongsTo(slot, person.uId, person.name)).length)
  const mean = counts.length === 0 ? 0 : counts.reduce((sum, count) => sum + count, 0) / counts.length
  return { jobCount, mean }
}

function Numbers({ numbers }: { numbers: PersonalNumbers }) {
  const items = [
    ['שיבוצים', numbers.jobCount],
    ['ממוצע', numbers.mean],
    ['ימים ביחידה', numbers.unitDays],
    ['ימים בבית', numbers.homeDays],
  ] as const
  return (
    <div className="grid grid-cols-4 gap-1 text-center">
      {items.map(([label, value]) => (
        <div key={label}>
          <p className="m-0 text-lg font-semibold text-emerald-950">{formatNumber(value)}</p>
          <p className="m-0 text-[11px] text-emerald-800">{label}</p>
        </div>
      ))}
    </div>
  )
}

type TodayRow = {
  key: string
  day: string
  jobName: string
  startHour: string
  endHour: string
  members: string[]
  missing: number
}

function clockOnDay(day: string, hour: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(`${day}T${hour}`)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const date = Number(match[3])
  const hours = Number(match[4])
  const minutes = Number(match[5])
  const value = new Date(year, month - 1, date, hours, minutes, 0, 0)
  if (value.getFullYear() !== year || value.getMonth() !== month - 1 || value.getDate() !== date) return null
  return value
}

function shiftEnd(day: string, startHour: string, endHour: string): Date | null {
  const start = clockOnDay(day, startHour)
  const end = clockOnDay(day, endHour)
  if (!start || !end) return null
  if (end.getTime() <= start.getTime()) end.setDate(end.getDate() + 1)
  return end
}

function inNextDay(day: string, startHour: string, endHour: string, now = new Date()): boolean {
  const start = clockOnDay(day, startHour)
  const end = shiftEnd(day, startHour, endHour)
  if (!start || !end) return false
  const until = now.getTime() + 24 * 60 * 60 * 1000
  return start.getTime() < until && end.getTime() > now.getTime()
}

function upcomingRows(slots: ScheduleSlot[], openings: ScheduleOpening[], now = new Date()): TodayRow[] {
  const rows = new Map<string, TodayRow>()
  const ensure = (day: string, jobName: string, startHour: string, endHour: string) => {
    const key = `${day}-${jobName}-${startHour}-${endHour}`
    const existing = rows.get(key)
    if (existing) return existing
    const created: TodayRow = { key, day, jobName, startHour, endHour, members: [], missing: 0 }
    rows.set(key, created)
    return created
  }
  for (const slot of slots.filter((item) => inNextDay(item.day, item.startHour, item.endHour, now))) {
    const row = ensure(slot.day, slot.jobName, slot.startHour, slot.endHour)
    if (slot.memberName) row.members.push(slot.memberName)
  }
  for (const opening of openings.filter((item) => inNextDay(item.day, item.startHour, item.endHour, now))) {
    ensure(opening.day, opening.jobName, opening.startHour, opening.endHour).missing += opening.missing
  }
  return [...rows.values()].sort((left, right) => left.day.localeCompare(right.day)
    || left.startHour.localeCompare(right.startHour)
    || left.jobName.localeCompare(right.jobName, 'he'))
}

export function HomeOverview() {
  const { user } = useUser()
  const [slots, setSlots] = useState<ScheduleSlot[] | null>(null)
  const [openings, setOpenings] = useState<ScheduleOpening[]>([])
  const [people, setPeople] = useState<ManagedUser[] | null>(null)
  const [days, setDays] = useState<DayCounts>({ unitDays: 0, homeDays: 0 })
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void getSchedule().then((schedule) => {
      if (!active) return
      if (!schedule) {
        setMessage('טעינת השיבוץ נכשלה')
        setSlots([])
        return
      }
      setSlots(schedule.slots)
      setOpenings(schedule.openings ?? [])
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!user) return
    let active = true
    void myDayCounts(user).then((counts) => {
      if (active) setDays(counts)
    }).catch(() => {
      if (active) setMessage('טעינת הימים נכשלה')
    })
    if (user.type !== 2 && user.type !== 3) return () => { active = false }
    void listUsers(user).then((roster) => {
      if (active) setPeople(roster)
    }).catch(() => {
      if (active) setMessage('טעינת המשתמשים נכשלה')
    })
    return () => {
      active = false
    }
  }, [user])

  if (!user) return null
  if (!slots) return <p className="m-0 text-sm text-emerald-800">טוען...</p>

  const mine = slots.filter((slot) => belongsTo(slot, user.uId, user.name))
  const next = mine
    .filter((slot) => !slot.done)
    .sort((left, right) => left.day.localeCompare(right.day) || left.startHour.localeCompare(right.startHour))[0]
  const typeOnes = (people ?? []).filter((person) => person.type === 1)
  const seen = new Map<string, { uId: string, name: string }>()
  for (const slot of slots) {
    const key = slot.memberId || slot.memberName
    if (!key || seen.has(key)) continue
    seen.set(key, { uId: slot.memberId || key, name: slot.memberName || key })
  }
  const cohort = typeOnes.length > 0
    ? typeOnes.map((person) => ({ uId: person.uId, name: person.name }))
    : [...seen.values()]
  const stats = assignmentStats(
    user.uId,
    user.name,
    slots,
    cohort.length > 0 ? cohort : [{ uId: user.uId, name: user.name }],
  )
  const numbers: PersonalNumbers = { ...stats, ...days }
  const upcoming = upcomingRows(slots, openings)
  const missingRank = (people ?? []).filter((person) => person.rank == null).length
  const openSeats = openings.reduce((sum, opening) => sum + opening.missing, 0)
  const manager = user.type === 2 || user.type === 3

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto">
      {message && <p className="m-0 text-sm font-medium text-red-700">{message}</p>}

      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-sm font-medium text-emerald-800">המספרים שלי</h2>
        <Numbers numbers={numbers} />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="m-0 text-sm font-medium text-emerald-800">משימה הבאה</h2>
        {next ? (
          <article className="rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3">
            <p className="m-0 font-semibold text-emerald-950">{next.jobName || 'שיבוץ'}</p>
            <p className="mt-1 text-sm text-emerald-800">{hebrewDate(next.day)}</p>
            <p className="mt-1 text-sm text-emerald-800" dir="ltr">{next.startHour}–{next.endHour}</p>
          </article>
        ) : (
          <p className="m-0 text-sm text-emerald-800">אין משימה קרובה</p>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="m-0 text-sm font-medium text-emerald-800">משימות היחידה</h2>
        {upcoming.length === 0 ? (
          <p className="m-0 text-sm text-emerald-800">אין משימות ב-24 השעות הקרובות</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {upcoming.map((row) => (
              <li key={row.key} className={`rounded-2xl border px-3 py-3 ${row.missing > 0 ? 'border-blue-200 bg-blue-50' : 'border-emerald-100'}`}>
                <p className="m-0 font-medium text-emerald-950">{row.jobName || 'משימה'}</p>
                <p className="mt-1 text-sm text-emerald-800">{hebrewDate(row.day)}</p>
                <p className="mt-1 text-sm text-emerald-800" dir="ltr">{row.startHour}–{row.endHour}</p>
                <p className="mt-1 text-sm text-emerald-900">
                  {row.members.length > 0 ? row.members.join(', ') : 'ללא משתמש'}
                </p>
                {row.missing > 0 && <p className="mt-1 text-sm text-blue-800">חסרים {row.missing}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {manager && (missingRank > 0 || openSeats > 0) && (
        <section className="flex flex-col gap-2">
          <h2 className="m-0 text-sm font-medium text-emerald-800">לטיפול</h2>
          {missingRank > 0 && (
            <Link to="/users" className="rounded-2xl border border-emerald-100 px-3 py-3 text-sm font-medium text-emerald-950">
              {missingRank} ללא דרגה
            </Link>
          )}
          {openSeats > 0 && (
            <Link to="/assignments" className="rounded-2xl border border-blue-200 bg-blue-50 px-3 py-3 text-sm font-medium text-blue-800">
              {openSeats} מקומות פנויים
            </Link>
          )}
        </section>
      )}
    </div>
  )
}
