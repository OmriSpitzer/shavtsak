export function SearchBar({
  value,
  onChange,
  placeholder = 'חיפוש',
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <input
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className="w-full rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-base text-emerald-950 outline-none transition placeholder:text-emerald-700/60 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
    />
  )
}
