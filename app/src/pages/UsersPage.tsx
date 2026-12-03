import { useCallback, useEffect, useState } from 'react'
import { type UserData } from '@shared/systemTypes.tsx'
import { listUsers } from '../../services/userService.tsx'
import { UserCard } from '../components/cards/UserCard.tsx'
import { SearchBar } from '../components/SearchBar.tsx'
import { useUser } from '../contexts/userContext.tsx'

function matchesQuery(person: UserData, query: string) {
  const needle = query.trim()
  if (needle === '') return true
  return [person.name, person.uId, person.mId].some((field) => field.includes(needle))
}

export function UsersPage() {
  const { user } = useUser()
  const [people, setPeople] = useState<UserData[] | null>(null)
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user || (user.type !== 2 && user.type !== 3)) return
    try {
      setPeople(await listUsers(user))
      setMessage(null)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'טעינת המשתמשים נכשלה')
    }
  }, [user])

  const dropUser = async (uId: string) => {
    setPeople((current) => current?.filter((person) => person.uId !== uId) ?? current)
    await load()
  }

  useEffect(() => {
    void load()
  }, [load])

  if (!user || (user.type !== 2 && user.type !== 3)) {
    return <p className="m-0 text-sm font-medium text-red-700">אין הרשאה לצפות במשתמשים</p>
  }
  if (!people) {
    return <p className="m-0 text-sm text-emerald-800">{message ?? 'טוען משתמשים...'}</p>
  }

  const shown = people.filter((person) => matchesQuery(person, query))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <SearchBar value={query} onChange={setQuery} />
      {message && <p className="m-0 shrink-0 text-sm font-medium text-red-700">{message}</p>}
      {people.length === 0 ? (
        <p className="m-0 text-sm text-emerald-800">אין משתמשים</p>
      ) : shown.length === 0 ? (
        <p className="m-0 text-sm text-emerald-800">אין תוצאות</p>
      ) : (
        <ul className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
          {shown.map((person) => (
            <UserCard key={person.uId} actor={user} person={person} onChanged={load} onDeleted={() => dropUser(person.uId)} />
          ))}
        </ul>
      )}
    </div>
  )
}
