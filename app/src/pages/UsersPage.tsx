import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { faFileImport } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type ManagedUser } from '@shared/systemTypes.tsx'
import { uploadExcel } from '../../services/excelFuncs.tsx'
import { importUsers, listUsers } from '../../services/userService.tsx'
import { UserCard } from '../components/cards/UserCard.tsx'
import { SearchBar } from '../components/SearchBar.tsx'
import { useUser } from '../contexts/userContext.tsx'

function matchesQuery(person: ManagedUser, query: string) {
  const needle = query.trim()
  if (needle === '') return true
  return [person.name, person.rank ?? '', person.uId, person.mId].some((field) => field.includes(needle))
}

export function UsersPage() {
  const { user } = useUser()
  const fileRef = useRef<HTMLInputElement>(null)
  const [people, setPeople] = useState<ManagedUser[] | null>(null)
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)

  const load = useCallback(async () => {
    if (!user || (user.type !== 2 && user.type !== 3)) return
    try {
      setPeople(await listUsers(user))
      setMessage(null)
      setNotice(null)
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

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !user) return
    setImporting(true)
    setMessage(null)
    setNotice(null)
    try {
      const tables = await uploadExcel(file)
      const sheet = tables[0]
      if (!sheet || sheet.rows.length === 0) {
        setMessage('הקובץ אינו תקין')
        return
      }
      const result = await importUsers(user, sheet.rows)
      setPeople(await listUsers(user))
      setNotice(`נוספו ${result.created}, עודכנו ${result.updated}`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'הייבוא נכשל')
    } finally {
      setImporting(false)
    }
  }

  if (!user || (user.type !== 2 && user.type !== 3)) {
    return <p className="m-0 text-sm font-medium text-red-700">אין הרשאה לצפות במשתמשים</p>
  }
  if (!people) {
    return <p className="m-0 text-sm text-emerald-800">{message ?? 'טוען משתמשים...'}</p>
  }

  const shown = people.filter((person) => matchesQuery(person, query))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <SearchBar value={query} onChange={setQuery} />
        </div>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={importing}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-sm shadow-emerald-600/20 disabled:opacity-50"
        >
          <FontAwesomeIcon icon={faFileImport} className="text-[10px]" />
          {importing ? 'מייבא...' : 'ייבוא'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls"
          className="sr-only"
          onChange={(event) => { void onFile(event) }}
        />
      </div>
      {message && <p className="m-0 shrink-0 text-sm font-medium text-red-700">{message}</p>}
      {notice && <p className="m-0 shrink-0 text-sm font-medium text-emerald-800">{notice}</p>}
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
