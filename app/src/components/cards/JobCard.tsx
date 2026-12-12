import { WEEKDAY_LABELS, type MissionRecord } from '@shared/systemTypes.tsx'

function showDate(value: string): string {
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return value
  return `${day}.${month}.${year}`
}

export function JobCard({
  job,
  roleName,
  selected = false,
  open = false,
  onSelect,
}: {
  job: MissionRecord
  roleName: string
  selected?: boolean
  open?: boolean
  onSelect: () => void
}) {
  const days = job.weekdays.map((day) => WEEKDAY_LABELS[day])

  return (
    <li className={`h-[8.25rem] overflow-hidden rounded-3xl border shadow-sm shadow-emerald-900/5 ${selected ? 'border-emerald-500 bg-emerald-50' : 'border-emerald-100 bg-white'}`}>
      <button
        type="button"
        aria-pressed={selected}
        aria-expanded={open}
        onClick={onSelect}
        className="flex h-full w-full flex-col px-3.5 py-2.5 text-start"
      >
        <div className="flex items-start justify-between gap-2">
          <p className="m-0 truncate text-base font-semibold text-emerald-950">{job.name}</p>
          <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-900" dir="ltr">{job.startHour}–{job.endHour}</span>
        </div>
        {open ? (
          <div className="mt-1.5 flex min-h-0 flex-1 flex-col justify-between gap-1 overflow-y-auto text-[11px] leading-4 text-emerald-950">
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 font-medium text-emerald-700">ימים</span>
              <span className="flex flex-wrap justify-end gap-0.5">
                {days.map((day) => (
                  <span key={day} className="rounded-full bg-white px-1.5 py-0.5 text-[10px] text-emerald-900">{day}</span>
                ))}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 font-medium text-emerald-700">מידע</span>
              <span className="whitespace-nowrap" dir="ltr">{showDate(job.startDate)} – {showDate(job.endDate)}</span>
            </div>
            <div className="flex items-start justify-between gap-2">
              <span className="shrink-0 font-medium text-emerald-700">שיבוץ</span>
              <span className="text-end">
                <span className="block">{job.minMembers === job.maxMembers ? job.minMembers : `${job.minMembers}–${job.maxMembers}`} נדרשים · {job.minRank}–{job.maxRank}</span>
                <span className="block">{job.qualifications.length > 0 ? job.qualifications.join(', ') : 'ללא הכשרות'} · {job.requireBreak ? 'הפסקה' : 'ללא הפסקה'}{job.preferLastPatrol === true ? ' · על בסיס סיור שירד' : ''}</span>
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-2 min-w-0">
            <p className="m-0 text-[11px] font-medium text-emerald-700">תפקיד</p>
            <p className="m-0 truncate text-sm text-emerald-950">{roleName || 'ללא תפקיד'}</p>
          </div>
        )}
      </button>
    </li>
  )
}
