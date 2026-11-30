import { useState, type ReactNode } from 'react'
import { PopupComponent } from './PopupComponent.tsx'

export function PopupContainer({
  title,
  label,
  disabled = false,
  children,
}: {
  title: string
  label: string
  disabled?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-emerald-900">{title}</span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-start text-base text-emerald-950 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 disabled:opacity-50"
      >
        {label}
      </button>
      {open && (
        <PopupComponent title={title} onClose={() => setOpen(false)}>
          {children}
        </PopupComponent>
      )}
    </div>
  )
}
