import type { ReactNode } from 'react'

export function SectionMain({ children }: { children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-emerald-100 bg-white p-6 shadow-lg shadow-emerald-900/5">
      {children}
    </section>
  )
}
