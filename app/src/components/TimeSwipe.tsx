import { useLayoutEffect, useRef } from 'react'

const ROW = 44
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
const MINUTES = [0, 15, 30, 45] as const

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function Wheel({
  label,
  options,
  value,
  disabled,
  compact,
  onChange,
}: {
  label: string
  options: readonly number[]
  value: number
  disabled: boolean
  compact: boolean
  onChange: (value: number) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const timer = useRef(0)
  const moving = useRef(false)
  const index = Math.max(0, options.indexOf(value))

  useLayoutEffect(() => {
    const node = scroller.current
    if (!node) return
    const top = index * ROW
    if (Math.abs(node.scrollTop - top) <= 1) return
    moving.current = true
    node.scrollTo({ top, behavior: 'auto' })
    moving.current = false
  }, [index])

  const settle = () => {
    const node = scroller.current
    if (!node || moving.current) return
    const next = Math.min(options.length - 1, Math.max(0, Math.round(node.scrollTop / ROW)))
    const top = next * ROW
    if (Math.abs(node.scrollTop - top) > 1) node.scrollTo({ top, behavior: 'smooth' })
    if (options[next] !== value) onChange(options[next])
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-xs font-medium text-emerald-800">{label}</span>
      <div className={`relative h-[132px] overflow-hidden ${compact ? 'w-11' : 'w-16'}`}>
        <div className="pointer-events-none absolute inset-x-1 top-1/2 z-10 h-11 -translate-y-1/2 rounded-xl bg-emerald-100" />
        <div className="pointer-events-none absolute inset-0 z-30 bg-[linear-gradient(to_bottom,white_0%,transparent_30%,transparent_70%,white_100%)]" />
        <div
          ref={scroller}
          aria-label={label}
          onScroll={() => {
            if (moving.current || disabled) return
            window.clearTimeout(timer.current)
            timer.current = window.setTimeout(settle, 90)
          }}
          className={`relative z-20 h-full overflow-y-auto overscroll-contain snap-y snap-mandatory select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${disabled ? 'pointer-events-none opacity-50' : ''}`}
        >
          <div className="h-11" />
          {options.map((option) => (
            <button
              key={option}
              type="button"
              disabled={disabled}
              onClick={() => onChange(option)}
              className="flex h-11 w-full snap-center items-center justify-center text-lg font-medium text-emerald-950"
            >
              {pad(option)}
            </button>
          ))}
          <div className="h-11" />
        </div>
      </div>
    </div>
  )
}

export function TimeSwipe({
  value,
  disabled = false,
  compact = false,
  onChange,
}: {
  value: string
  disabled?: boolean
  compact?: boolean
  onChange: (value: string) => void
}) {
  const [hourText, minuteText] = value.split(':')
  const parsedHour = Number(hourText)
  const parsedMinute = Number(minuteText)
  const hour = Number.isInteger(parsedHour) && parsedHour >= 0 && parsedHour <= 23 ? parsedHour : 0
  const minute = MINUTES.includes(parsedMinute as (typeof MINUTES)[number]) ? parsedMinute : 0

  return (
    <div dir="ltr" className={`flex w-full items-end justify-center rounded-2xl border border-emerald-200 bg-white py-2 ${compact ? 'gap-1 px-1' : 'gap-2 px-3'}`}>
      <Wheel
        label="שעה"
        options={HOURS}
        value={hour}
        disabled={disabled}
        compact={compact}
        onChange={(next) => onChange(`${pad(next)}:${pad(minute)}`)}
      />
      <span className="pb-10 text-lg font-semibold text-emerald-900">:</span>
      <Wheel
        label="דקות"
        options={MINUTES}
        value={minute}
        disabled={disabled}
        compact={compact}
        onChange={(next) => onChange(`${pad(hour)}:${pad(next)}`)}
      />
    </div>
  )
}
