import { type DirectoryUser } from '@shared/systemTypes.tsx'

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
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <p className="m-0 font-semibold text-emerald-950">{person.name}</p>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium ${color ? '' : 'bg-emerald-100 text-emerald-900'}`}
            style={color ? { backgroundColor: color, color: rankInk(color) } : undefined}
          >
            {person.rank ?? 'ללא דרגה'}
          </span>
          {person.qualifications.length > 0 ? person.qualifications.map((item) => (
            <span key={item} className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-xs text-emerald-900">{item}</span>
          )) : (
            <span className="text-xs text-emerald-700">ללא הכשרות</span>
          )}
        </div>
        <p className="m-0 text-sm text-emerald-800">ת.ז <span dir="ltr">{person.uId}</span></p>
      </button>
    </li>
  )
}
