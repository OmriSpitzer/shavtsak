import type { ReactNode } from 'react'

export function SectionMain({ children, fill = true, dense = false, shrink = false }: { children: ReactNode, fill?: boolean, dense?: boolean, shrink?: boolean }) {
  const size = fill ? 'min-h-0 flex-1 overflow-hidden' : shrink ? 'min-h-0 shrink overflow-y-auto' : 'shrink-0'
  return (
    <section className={`flex flex-col rounded-3xl border border-emerald-100 bg-white shadow-lg shadow-emerald-900/5 ${dense ? 'gap-2 p-3' : 'gap-4 p-6'} ${size}`}>
      {children}
    </section>
  )
}
