import { SectionMain } from '../components/SectionMain.tsx'
import { useError } from '../contexts/errorContext.tsx'

export function ErrorPage() {
  const { error } = useError()

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <SectionMain>
          <div className="text-center">
            <span className="mx-auto mb-5 block size-3 rounded-full bg-emerald-500 shadow-md shadow-emerald-500/40" />
            <p className="m-0 text-balance text-lg font-medium leading-relaxed text-emerald-950">{error}</p>
          </div>
        </SectionMain>
      </div>
    </main>
  )
}
