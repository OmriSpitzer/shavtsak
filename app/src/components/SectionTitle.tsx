// Section Title component
export function SectionTitle({ title, subtitle }: { title: string, subtitle?: string }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-emerald-100 bg-white p-2 shadow-lg shadow-emerald-900/5">
      {/* Main Title */}
      <h3 className="text-xs font-medium text-emerald-600">
        {title}
      </h3>

      {/* Subtitle */}
      {subtitle && (
        <h1 className="text-2xl font-bold tracking-tight text-emerald-950">
          {subtitle}
        </h1>
      )}
    </div>
  )
}

export default SectionTitle
