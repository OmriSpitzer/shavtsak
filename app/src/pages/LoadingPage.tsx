import { Button } from '../components/ButtonComponent.tsx'
import { Loader } from '../components/Loader.tsx'
import { SectionMain } from '../components/SectionMain.tsx'
import { useLoad } from '../contexts/loadContext.tsx'

// Loading Page's Component
const LoadingPage = () => {
  const { status, message, retryLoading } = useLoad()
  const failed = status === 'failed'

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <SectionMain>
          <div className="flex flex-col items-center gap-6 text-center">
            <Loader still={failed} />
            {failed && (
              <>
                <p className="m-0 text-lg font-medium leading-relaxed text-emerald-950">{message}</p>
                <Button type="button" onClick={retryLoading}>
                  נסו שוב
                </Button>
              </>
            )}
          </div>
        </SectionMain>
      </div>
    </main>
  )
}

export default LoadingPage