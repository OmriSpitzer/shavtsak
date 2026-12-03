import { useEffect, useState, type FormEvent } from 'react'
import {
  canManageUser,
  type UserData,
  type UserType,
} from '@shared/systemTypes.tsx'
import { Button } from '../ButtonComponent.tsx'
import { deleteUser, updateUser } from '../../../services/userService.tsx'

const TYPE_LABEL: Record<UserType, string> = {
  1: 'סוג 1',
  2: 'סוג 2',
  3: 'סוג 3',
}

const fieldClass = 'rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-base text-emerald-950 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100'

export function UserCard({
  actor,
  person,
  onChanged,
  onDeleted,
}: {
  actor: UserData
  person: UserData
  onChanged: () => Promise<void>
  onDeleted: () => Promise<void>
}) {
  const allowed = canManageUser(actor.type, person.type)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [name, setName] = useState(person.name)
  const [type, setType] = useState<UserType>(person.type)

  useEffect(() => {
    setName(person.name)
    setType(person.type)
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
      await updateUser(actor, person.uId, {
        name: name.trim(),
        type,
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
      await deleteUser(actor, person.uId)
      await onDeleted()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'המחיקה נכשלה')
      setPending(false)
    }
  }

  return (
    <li className={`rounded-3xl border shadow-sm shadow-emerald-900/5 ${open ? 'border-emerald-200 bg-emerald-100' : 'border-emerald-100 bg-white'}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full flex-col gap-1 px-4 py-4 text-start"
      >
        <p className="font-semibold text-emerald-950">{person.name}</p>
        <p className="flex items-center gap-x-2 whitespace-nowrap text-sm text-emerald-800">
          <span>ת.ז <span dir="ltr">{person.uId}</span></span>
          <span>מ.א. <span dir="ltr">{person.mId}</span></span>
        </p>
      </button>

      {open && (
        <div className="flex flex-col gap-3 border-t border-emerald-100 px-4 py-4">
          <p className="text-sm text-emerald-800">{TYPE_LABEL[person.type]}</p>

          {allowed && !editing && !confirming && (
            <div className="flex gap-2">
              <Button type="button" className="flex-1" onClick={() => { setMessage(null); setEditing(true) }}>
                עדכון
              </Button>
              {person.uId !== actor.uId && (
                <Button type="button" variant="muted" className="flex-1" onClick={() => { setMessage(null); setConfirming(true) }}>
                  מחיקה
                </Button>
              )}
            </div>
          )}

          {allowed && confirming && (
            <div className="flex gap-2">
              <Button type="button" variant="danger" className="flex-1" disabled={pending} onClick={() => { void remove() }}>
                {pending ? 'מוחק...' : 'אישור מחיקה'}
              </Button>
              <Button type="button" variant="muted" className="flex-1" disabled={pending} onClick={() => setConfirming(false)}>
                ביטול
              </Button>
            </div>
          )}

          {allowed && editing && (
            <form onSubmit={save} className="flex flex-col gap-3">
              <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
                שם
                <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} disabled={pending} />
              </label>
              {actor.type === 3 && (
                <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
                  סוג
                  <select
                    className={fieldClass}
                    value={type}
                    onChange={(event) => setType(Number(event.target.value) as UserType)}
                    disabled={pending}
                  >
                    <option value={1}>סוג 1</option>
                    <option value={2}>סוג 2</option>
                    <option value={3}>סוג 3</option>
                  </select>
                </label>
              )}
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
    </li>
  )
}
