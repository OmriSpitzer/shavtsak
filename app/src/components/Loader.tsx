// Loader component
const LETTERS = ['ש', 'ב', 'צ', 'ק'] as const

export function Loader({ still = false }: { still?: boolean }) {
  return (
    <span
      role="status"
      aria-label="טוען"
      className={`relative inline-grid size-52 place-items-center ${still ? 'loader-still' : ''}`}
    >
      <svg viewBox="0 0 120 120" className="loader-ring absolute inset-0 size-full" aria-hidden>
        <circle cx="60" cy="60" r="54" fill="none" className="stroke-emerald-100" strokeWidth="2.5" />
        <circle
          cx="60"
          cy="60"
          r="54"
          fill="none"
          pathLength={100}
          className="loader-arc stroke-emerald-700"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
      <span dir="rtl" className="inline-flex items-end gap-1 text-4xl font-black leading-none text-emerald-950">
        {LETTERS.map((letter, index) => (
          <span
            key={letter}
            aria-hidden
            className="loader-letter"
            style={{ animationDelay: `${index * 0.16}s` }}
          >
            {letter}
          </span>
        ))}
      </span>
    </span>
  )
}
