import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'

export function PopupComponent({
  title,
  children,
  onClose,
}: {
  title: string
  children: ReactNode
  onClose: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-emerald-950/40 px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex max-h-[85dvh] w-full max-w-sm flex-col overflow-hidden rounded-3xl bg-white shadow-xl shadow-emerald-900/20"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-label="סגירה"
          onClick={onClose}
          className="absolute top-3 left-3 z-10 flex size-7 items-center justify-center rounded-full text-emerald-800 hover:bg-emerald-50"
        >
          <FontAwesomeIcon icon={faXmark} />
        </button>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-12 pb-5">
          {children}
        </div>
      </div>
    </div>
  )
}
