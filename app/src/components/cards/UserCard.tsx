import { type DirectoryUser, type LaterStatus, type TodayStatus } from '@shared/systemTypes.tsx'

const TODAY_LABEL: Record<TodayStatus, string> = {
  home: 'בית',
  miluim: 'בסיס',
  go: 'יוצא',
  return: 'חוזר',
}

const LATER_LABEL: Record<LaterStatus, string> = {
  home: 'בית',
  miluim: 'בסיס',
  go: 'יוצא',
  return: 'חוזר',
}

const STATUS_TONE: Record<LaterStatus, string> = {
  home: 'bg-sky-100 text-sky-900',
  miluim: 'bg-emerald-100 text-emerald-900',
  go: 'bg-amber-100 text-amber-950',
  return: 'bg-violet-100 text-violet-900',
}

function laterText(status: LaterStatus, hours: number): string {
  const label = LATER_LABEL[status]
  if (status === 'go' || status === 'return') return `${label} ${hours}`
  return label
}

function todayClass(status: TodayStatus): string {
  return `shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_TONE[status]}`
}

function laterClass(): string {
  return 'shrink-0 text-[11px] font-medium text-emerald-800'
}

function rankInk(color: string): string {
  const hex = color.replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return '#ffffff'
  const red = parseInt(hex.slice(0, 2), 16)
  const green = parseInt(hex.slice(2, 4), 16)
  const blue = parseInt(hex.slice(4, 6), 16)
  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255
  return luminance > 0.62 ? '#064e3b' : '#ffffff'
}

export function UserCard({
  person,
  selected = false,
  onSelect,
}: {
  person: DirectoryUser
  selected?: boolean
  onSelect: () => void
}) {
  const color = person.rankColor
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={`flex w-full flex-col gap-1 rounded-3xl border px-3.5 py-3 text-start shadow-sm shadow-emerald-900/5 ${selected ? 'border-emerald-500 bg-emerald-50' : 'border-emerald-100 bg-white'}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
            <p className="m-0 font-semibold text-emerald-950">{person.name}</p>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${color ? '' : 'bg-emerald-100 text-emerald-900'}`}
              style={color ? { backgroundColor: color, color: rankInk(color) } : undefined}
            >
              {person.rank ?? 'ללא דרגה'}
            </span>
          </div>
          <span className={todayClass(person.status)}>{person.status === 'go' || person.status === 'return' ? `${TODAY_LABEL[person.status]} ${person.statusHours}` : TODAY_LABEL[person.status]}</span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {person.qualifications.length > 0 ? person.qualifications.map((item) => (
            <span key={item} className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-xs text-emerald-900">{item}</span>
          )) : (
            <span className="text-xs text-emerald-700">ללא הכשרות</span>
          )}
        </div>
        <div className="flex min-w-0 flex-wrap justify-end gap-1.5">
          <span className={laterClass()}>{`מחר ${laterText(person.statusTomorrow, person.statusTomorrowHours)}`}</span>
          <span className={laterClass()}>{`אח״כ ${laterText(person.statusDayAfter, person.statusDayAfterHours)}`}</span>
        </div>
      </button>
    </li>
  )
}
