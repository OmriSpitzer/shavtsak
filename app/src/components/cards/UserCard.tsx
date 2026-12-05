import { useEffect, useState, type FormEvent } from 'react'
import { type UserData } from '@shared/systemTypes.tsx'
import { Button } from '../ButtonComponent.tsx'
import { deleteUser, updateUser } from '../../../services/userService.tsx'

const fieldClass = 'rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-base text-emerald-950 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100'

export function UserCard({
  person,
  onChanged,
  onDeleted,
  selectable = false,
  selected = false,
  onToggle,
}: {
  person: UserData
  onChanged: () => Promise<void>
  onDeleted: () => Promise<void>
  selectable?: boolean
  selected?: boolean
  onToggle?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [name, setName] = useState(person.name)

  useEffect(() => {
    setName(person.name)
  }, [person])

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (name.trim() === '') {
      setMessage('שם חסר')
      return
    }
    setPending(true)
    setMessage(null)
    try {
      await updateUser(person.uId, {
        name: name.trim(),
      })
      setEditing(false)
      await onChanged()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'העדכון נכשל')
    } finally {
      setPending(false)
    }
  }

  const remove = async () => {
    setPending(true)
    setMessage(null)
    try {
      await deleteUser(person.uId)
      await onDeleted()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'המחיקה נכשלה')
      setPending(false)
    }
  }

  return (
    <li className={`flex items-stretch rounded-3xl border shadow-sm shadow-emerald-900/5 ${selected ? 'border-emerald-500 bg-emerald-50' : open ? 'border-emerald-200 bg-emerald-100' : 'border-emerald-100 bg-white'}`}>
      {selectable && (
        <label className="flex items-center px-3">
          <input
            type="checkbox"
            className="size-5 accent-emerald-600"
            checked={selected}
            onChange={() => onToggle?.()}
            aria-label={`בחירת ${person.name}`}
          />
        </label>
      )}
      <div className="min-w-0 flex-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full flex-col gap-1 px-4 py-4 text-start"
      >
        <p className="font-semibold text-emerald-950">{person.name}</p>
        <p className="flex items-center gap-x-2 whitespace-nowrap text-sm text-emerald-800">
          <span>ת.ז <span dir="ltr">{person.uId}</span></span>
        </p>
      </button>

      {open && (
        <div className="flex flex-col gap-3 border-t border-emerald-100 px-4 py-4">
          {!editing && !confirming && (
            <div className="flex gap-2">
              <Button type="button" className="flex-1" onClick={() => { setMessage(null); setEditing(true) }}>
                עדכון
              </Button>
              <Button type="button" variant="muted" className="flex-1" onClick={() => { setMessage(null); setConfirming(true) }}>
                מחיקה
              </Button>
            </div>
          )}

          {confirming && (
            <div className="flex gap-2">
              <Button type="button" variant="danger" className="flex-1" disabled={pending} onClick={() => { void remove() }}>
                {pending ? 'מוחק...' : 'אישור מחיקה'}
              </Button>
              <Button type="button" variant="muted" className="flex-1" disabled={pending} onClick={() => setConfirming(false)}>
                ביטול
              </Button>
            </div>
          )}

          {editing && (
            <form onSubmit={save} className="flex flex-col gap-3">
              <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
                שם
                <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} disabled={pending} />
              </label>
              <div className="flex gap-2">
                <Button type="submit" className="flex-1" disabled={pending || name.trim() === ''}>
                  {pending ? 'שומר...' : 'שמירה'}
                </Button>
                <Button type="button" variant="muted" className="flex-1" disabled={pending} onClick={() => setEditing(false)}>
                  ביטול
                </Button>
              </div>
            </form>
          )}

          {message && <p className="m-0 text-sm font-medium text-red-700">{message}</p>}
        </div>
      )}
      </div>
    </li>
  )
}
