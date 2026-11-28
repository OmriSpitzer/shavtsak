import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../components/ButtonComponent.tsx'
import { SectionMain } from '../components/SectionMain.tsx'
import SectionTitle from '../components/SectionTitle.tsx'
import { useLoad } from '../contexts/loadContext.tsx'
import { useUser } from '../contexts/userContext.tsx'
import { loginUser } from '../../services/userService.tsx'
import { useError } from '../contexts/errorContext.tsx'
import InputField from '../components/InputField.tsx'

// Login Page's Component
export function LoginPage() {
  const { startLoading, stopLoading } = useLoad()
  const { setUser } = useUser()
  const navigate = useNavigate()
  const [identifier, setIdentifier] = useState('')
  const { error, setError, clearError } = useError()

  // Handle login
  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    // #TODO: validate
    if (identifier.trim() === '') return
    clearError()
    await startLoading(identifier)

    // Get user data
    const user = await loginUser(identifier)

    stopLoading()
    if (user) setUser(user)
    else {
      setError('מספר זהות או מספר אישי לא תקין')
      return
    }
    navigate('/')
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="flex w-full max-w-sm flex-col gap-4">
        {/* Title */}
        <SectionTitle title="מערכת שיבוץ" subtitle="שבצ״ק" />

        {/* Form */}
        <SectionMain>
          <form onSubmit={handleLogin} className="flex flex-col gap-5">
            {/* Input Field */}
            <InputField
              label="הזין מספר זהות או מספר אישי"
              id="identifier"
              onChange={setIdentifier}
              disabled={false}
            />

            {/* Submit Button */}
            {error && <p className="m-0 text-sm font-medium text-red-700">{error}</p>}

            <Button type="submit" disabled={identifier.trim() === ''}>
              כניסה
            </Button>
          </form>
        </SectionMain>
      </div>
    </main>
  )
}
