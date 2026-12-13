import { useEffect, useRef, useState } from 'react'

const partClass = 'w-full rounded-xl border border-emerald-200 bg-white px-1 py-2 text-center text-base text-emerald-950 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 disabled:opacity-50'

function splitIso(value: string): { day: string, month: string, year: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return { day: '', month: '', year: '' }
  return { year: match[1], month: match[2], day: match[3] }
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function clampDay(day: string, month: string, year: string): string {
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) return day
  const date = Number(day)
  const monthNumber = Number(month)
  const yearNumber = Number(year)
  if (monthNumber < 1 || monthNumber > 12 || date < 1) return day
  const max = daysInMonth(yearNumber, monthNumber)
  if (date <= max) return day
  return String(max)
}

function toIso(day: string, month: string, year: string): string {
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) return ''
  const date = Number(day)
  const monthNumber = Number(month)
  const yearNumber = Number(year)
  if (monthNumber < 1 || monthNumber > 12 || date < 1) return ''
  if (date > daysInMonth(yearNumber, monthNumber)) return ''
  return `${year}-${String(monthNumber).padStart(2, '0')}-${String(date).padStart(2, '0')}`
}

function digits(value: string, max: number): string {
  return value.replace(/\D/g, '').slice(0, max)
}

export function DateComponent({
  value,
  disabled = false,
  onChange,
}: {
  value: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const initial = splitIso(value)
  const [day, setDay] = useState(initial.day)
  const [month, setMonth] = useState(initial.month)
  const [year, setYear] = useState(initial.year)
  const emitted = useRef(value)

  useEffect(() => {
    if (value === emitted.current) return
    emitted.current = value
    const next = splitIso(value)
    setDay(next.day)
    setMonth(next.month)
    setYear(next.year)
  }, [value])

  const commit = (nextDay: string, nextMonth: string, nextYear: string) => {
    const dayValue = clampDay(nextDay, nextMonth, nextYear)
    setDay(dayValue)
    setMonth(nextMonth)
    setYear(nextYear)
    const iso = toIso(dayValue, nextMonth, nextYear)
    if (!iso) return
    if (iso === emitted.current) return
    emitted.current = iso
    onChange(iso)
  }

  return (
    <div dir="ltr" className="grid grid-cols-[3.2rem_auto_3.2rem_auto_4.6rem] items-end justify-center gap-1">
      <label className="flex flex-col gap-1 text-center text-xs font-medium text-emerald-800">
        יום
        <input
          inputMode="numeric"
          aria-label="יום"
          disabled={disabled}
          maxLength={2}
          value={day}
          placeholder="DD"
          onChange={(event) => commit(digits(event.target.value, 2), month, year)}
          className={partClass}
        />
      </label>
      <span className="pb-2 text-lg font-semibold text-emerald-900">/</span>
      <label className="flex flex-col gap-1 text-center text-xs font-medium text-emerald-800">
        חודש
        <input
          inputMode="numeric"
          aria-label="חודש"
          disabled={disabled}
          maxLength={2}
          value={month}
          placeholder="MM"
          onChange={(event) => commit(day, digits(event.target.value, 2), year)}
          className={partClass}
        />
      </label>
      <span className="pb-2 text-lg font-semibold text-emerald-900">/</span>
      <label className="flex flex-col gap-1 text-center text-xs font-medium text-emerald-800">
        שנה
        <input
          inputMode="numeric"
          aria-label="שנה"
          disabled={disabled}
          maxLength={4}
          value={year}
          placeholder="YYYY"
          onChange={(event) => commit(day, month, digits(event.target.value, 4))}
          className={partClass}
        />
      </label>
    </div>
  )
}
