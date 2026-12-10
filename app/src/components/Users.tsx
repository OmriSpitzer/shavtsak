import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { faCheck, faDownload, faFileExport, faFileImport, faPen, faPlus, faSquareCheck, faTrash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { exportUsersExcel, readFirstSheet } from '@shared/excelFuncs.ts'
import { type DayStatus, type DirectoryUser } from '@shared/systemTypes.tsx'

import { listQualifications, listRanks } from '../../services/jobService.tsx'
import { createUser, deleteUser, importStatuses, importUsers, listUsers, updateUser } from '../../services/userService.tsx'
import { useBarActions, type BarAction } from './ActionBar.tsx'
import { Button } from './ButtonComponent.tsx'
import { UserCard } from './cards/UserCard.tsx'
import { PopupComponent } from './PopupComponent.tsx'
import { SearchBar } from './SearchBar.tsx'

const fieldClass = 'rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-base text-emerald-950 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100'

function choiceClass(selected: boolean): string {
  return `rounded-2xl border px-3 py-2 text-sm font-medium transition ${selected ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-emerald-200 bg-white text-emerald-900'}`
}

function formatUpdatedAt(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${date.getDate()}/${date.getMonth() + 1} ${hour}:${minute}`
}

function showDate(value: string): string {
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return value
  return `${day}.${month}.${year}`
}

type FilePhase = 'idle' | 'downloading' | 'done'

function matchesQuery(person: DirectoryUser, query: string) {
  const needle = query.trim()
  if (needle === '') return true
  return person.name.includes(needle)
}

// function qualificationColumns(people: DirectoryUser[], catalog: string[]): string[] {
//   const known = new Set(catalog)
//   const extra: string[] = []
//   for (const person of people) {
//     for (const name of person.qualifications) {
//       if (!known.has(name) && !extra.includes(name)) extra.push(name)
//     }
//   }
//   extra.sort((left, right) => left.localeCompare(right, 'he'))
//   return [...catalog, ...extra]
// }

export function Users() {
  const [people, setPeople] = useState<DirectoryUser[] | null>(null)
  const [catalog, setCatalog] = useState<string[]>([])
  const [ranks, setRanks] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [editing, setEditing] = useState<DirectoryUser | 'new' | null>(null)
  const [name, setName] = useState('')
  const [rank, setRank] = useState('')
  const [qualifications, setQualifications] = useState<string[]>([])
  const [days, setDays] = useState<Record<string, DayStatus>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [deleteStep, setDeleteStep] = useState<0 | 1>(0)
  const [pending, setPending] = useState(false)
  const [importPhase, setImportPhase] = useState<FilePhase>('idle')
  const [exportPhase, setExportPhase] = useState<FilePhase>('idle')
  const [statusCurrent, setStatusCurrent] = useState(false)
  const [statusUpdatedAt, setStatusUpdatedAt] = useState<string | null>(null)
  const [statusPhase, setStatusPhase] = useState<FilePhase>('idle')
  const [notice, setNotice] = useState<{ text: string, tone: 'ok' | 'error' } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const statusFileRef = useRef<HTMLInputElement>(null)
  const exportLock = useRef(false)
  const statusLock = useRef(false)
  const timer = useRef<number | null>(null)
  const statusTimer = useRef<number | null>(null)

  const load = useCallback(async () => {
    try {
      const [directory, nextCatalog, nextRanks] = await Promise.all([listUsers(), listQualifications(), listRanks()])
      setPeople(directory.users)
      setStatusCurrent(directory.statusCurrent)
      setStatusUpdatedAt(directory.statusUpdatedAt)
      setCatalog(nextCatalog.map((item) => item.name))
      setRanks(nextRanks.map((item) => item.name))
      setMessage(null)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'טעינת המשתמשים נכשלה')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    if (statusTimer.current !== null) window.clearTimeout(statusTimer.current)
  }, [])

  const finishFile = (kind: 'import' | 'export') => {
    const setPhase = kind === 'import' ? setImportPhase : setExportPhase
    setPhase('done')
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      timer.current = null
      exportLock.current = false
      setPhase('idle')
    }, 900)
  }

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || importPhase === 'downloading') return
    setNotice(null)
    setDeleteStep(0)
    setExportPhase('idle')
    exportLock.current = false
    setImportPhase('downloading')
    try {
      const result = await importUsers(await readFirstSheet(file))
      setNotice({ text: `נוספו ${result.created} · עודכנו ${result.updated}`, tone: 'ok' })
      finishFile('import')
      await load()
    } catch (error) {
      setImportPhase('idle')
      setNotice({ text: error instanceof Error ? error.message : 'הייבוא נכשל', tone: 'error' })
    }
  }

  const shown = people?.filter((person) => matchesQuery(person, query)) ?? []
  const busy = pending || importPhase === 'downloading' || exportPhase === 'downloading' || statusPhase === 'downloading'
  const deleteQuestion = selected.size === 1 ? 'למחוק משתמש אחד?' : `למחוק ${selected.size} משתמשים?`

  const startStatusImport = () => {
    if (statusLock.current || busy) return
    setNotice(null)
    setDeleteStep(0)
    statusFileRef.current?.click()
  }

  const onStatusFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || statusLock.current || statusPhase === 'downloading') return
    statusLock.current = true
    setNotice(null)
    setDeleteStep(0)
    setStatusPhase('downloading')
    try {
      const result = await importStatuses(await readFirstSheet(file))
      await load()
      setNotice({ text: `עודכנו ${result.updated}`, tone: 'ok' })
      setStatusPhase('done')
      if (statusTimer.current !== null) window.clearTimeout(statusTimer.current)
      statusTimer.current = window.setTimeout(() => {
        statusTimer.current = null
        statusLock.current = false
        setStatusPhase('idle')
      }, 900)
    } catch (error) {
      statusLock.current = false
      setStatusPhase('idle')
      setNotice({ text: error instanceof Error ? error.message : 'הייבוא נכשל', tone: 'error' })
    }
  }

  const choose = (personName: string) => {
    setNotice(null)
    setDeleteStep(0)
    if (selecting) {
      const next = new Set(selected)
      if (next.has(personName)) next.delete(personName)
      else next.add(personName)
      if (editing && editing !== 'new' && (next.size !== 1 || !next.has(editing.name))) setEditing(null)
      setSelected(next)
      return
    }
    if (editing && editing !== 'new' && editing.name !== personName) setEditing(null)
    setSelected(new Set([personName]))
  }

  const clearForm = () => {
    setName('')
    setRank('')
    setQualifications([])
    setDays({})
    setFormError(null)
  }

  const openCreate = () => {
    clearForm()
    setNotice(null)
    setDeleteStep(0)
    setEditing('new')
  }

  const openEdit = (person: DirectoryUser) => {
    setName(person.name)
    setRank(person.rank ?? '')
    setQualifications([...person.qualifications])
    setDays({ ...(person.days ?? {}) })
    setFormError(null)
    setNotice(null)
    setDeleteStep(0)
    setEditing(person)
  }

  const toggleQualification = (qualification: string) => {
    setQualifications((current) => (
      current.includes(qualification)
        ? current.filter((item) => item !== qualification)
        : [...current, qualification]
    ))
  }

  const setDay = (day: string, status: DayStatus) => {
    setDays((current) => ({ ...current, [day]: status }))
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editing) return
    if (name.trim() === '') {
      setFormError('שם חסר')
      return
    }
    const update = {
      name: name.trim(),
      rank: rank === '' ? null : rank,
      qualifications: catalog.filter((item) => qualifications.includes(item)),
      days,
    }
    setPending(true)
    setFormError(null)
    try {
      if (editing === 'new') await createUser(update)
      else await updateUser(editing.name, update)
      setEditing(null)
      await load()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : editing === 'new' ? 'יצירת המשתמש נכשלה' : 'העדכון נכשל')
    } finally {
      setPending(false)
    }
  }

  const startExport = () => {
    if (exportLock.current || busy) return
    exportLock.current = true
    setNotice(null)
    setDeleteStep(0)
    setImportPhase('idle')
    setExportPhase('downloading')
    if (timer.current !== null) window.clearTimeout(timer.current)
    try {
      exportUsersExcel((people ?? []).map((person) => ({
        name: person.name,
        rank: person.rank,
        qualifications: person.qualifications,
        days: person.days ?? {},
      })))
      finishFile('export')
    } catch {
      exportLock.current = false
      setExportPhase('idle')
      setNotice({ text: 'הייצוא נכשל', tone: 'error' })
    }
  }

  const confirmDelete = async () => {
    if (pending || selected.size === 0) return
    const names = (people ?? []).filter((person) => selected.has(person.name)).map((person) => person.name)
    if (names.length === 0) return
    setPending(true)
    setNotice(null)
    const removed: string[] = []
    try {
      for (const personName of names) {
        await deleteUser(personName)
        removed.push(personName)
      }
      setDeleteStep(0)
      setSelecting(false)
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'המחיקה נכשלה', tone: 'error' })
    } finally {
      setSelected((current) => {
        const next = new Set(current)
        for (const personName of removed) next.delete(personName)
        return next
      })
      setPending(false)
      await load()
    }
  }

  const filePhase = (phase: FilePhase, idle: string) => (
    phase === 'downloading' ? 'מוריד' : phase === 'done' ? 'בוצע' : idle
  )
  const chosen = people?.find((person) => selected.has(person.name))
  const editingUser = editing !== null && editing !== 'new'
  const actions: BarAction[] = [
    {
      key: 'add',
      label: 'הוספה',
      icon: faPlus,
      tone: 'primary',
      disabled: busy,
      pressed: editing === 'new',
      onClick: openCreate,
    },
    {
      key: 'import',
      label: importPhase === 'downloading' ? 'מייבא' : importPhase === 'done' ? 'בוצע' : 'ייבוא',
      icon: importPhase === 'done' ? faCheck : importPhase === 'downloading' ? faDownload : faFileImport,
      tone: 'primary',
      disabled: busy,
      pressed: importPhase !== 'idle',
      busy: importPhase === 'downloading',
      onClick: () => {
        setNotice(null)
        setDeleteStep(0)
        fileRef.current?.click()
      },
    },
    {
      key: 'select',
      label: 'בחירה',
      icon: faSquareCheck,
      tone: 'primary',
      disabled: busy,
      pressed: selecting,
      onClick: () => {
        setNotice(null)
        setDeleteStep(0)
        setSelecting((current) => !current)
      },
    },
    {
      key: 'edit',
      label: 'עדכון',
      icon: faPen,
      tone: editingUser || selected.size === 1 ? 'primary' : 'muted',
      disabled: busy || selected.size !== 1,
      pressed: editingUser,
      onClick: () => {
        if (!chosen || selected.size !== 1) return
        openEdit(chosen)
      },
    },
    {
      key: 'delete',
      label: pending && deleteStep > 0 ? 'מוחק...' : 'מחיקה',
      icon: faTrash,
      tone: 'danger',
      disabled: selected.size === 0 || busy,
      pressed: deleteStep > 0,
      onClick: () => {
        setNotice(null)
        setDeleteStep(1)
      },
    },
  ]
  const barNotice = (
    <>
      {deleteStep === 1 && selected.size > 0 && (
        <div className="mb-2 flex flex-col gap-1 px-2 text-center">
          <p className="m-0 text-[11px] text-emerald-900">{deleteQuestion}</p>
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => { void confirmDelete() }} className="flex-1 rounded-xl bg-red-600 px-2 py-1.5 text-xs font-medium text-white disabled:opacity-50">{pending ? 'מוחק...' : 'אישור מחיקה'}</button>
            <button type="button" disabled={pending} onClick={() => setDeleteStep(0)} className="flex-1 rounded-xl bg-stone-200 px-2 py-1.5 text-xs font-medium text-stone-700 disabled:opacity-50">ביטול</button>
          </div>
        </div>
      )}
      {notice && <p className={`m-0 mb-2 px-2 text-center text-[11px] font-medium ${notice.tone === 'error' ? 'text-red-700' : 'text-emerald-800'}`}>{notice.text}</p>}
    </>
  )
  useBarActions(people ? actions : [], barNotice, `${deleteStep}-${importPhase}-${exportPhase}-${statusPhase}-${pending}-${selecting}-${selected.size}-${editing === 'new'}-${editingUser}-${notice?.text ?? ''}`)
  if (!people) {
    return <p className="m-0 text-sm text-emerald-800">{message ?? 'טוען משתמשים...'}</p>
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="flex shrink-0 items-center gap-2">
            <div className="min-w-0 flex-1">
              <SearchBar value={query} onChange={setQuery} />
            </div>
            <button
              type="button"
              aria-label={filePhase(exportPhase, 'ייצוא')}
              aria-busy={exportPhase === 'downloading'}
              disabled={busy}
              onClick={startExport}
              className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"
            >
              <FontAwesomeIcon icon={exportPhase === 'done' ? faCheck : exportPhase === 'downloading' ? faDownload : faFileExport} className="text-lg" />
            </button>
            <button
              type="button"
              aria-label={statusPhase === 'downloading' ? 'מייבא' : statusPhase === 'done' ? 'בוצע' : 'ייבוא דוח 1'}
              aria-busy={statusPhase === 'downloading'}
              disabled={statusPhase === 'downloading' || busy}
              onClick={startStatusImport}
              className={`flex h-12 shrink-0 items-center justify-center rounded-2xl px-3 text-sm font-medium text-white disabled:opacity-40 ${statusCurrent ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}`}
            >
              {statusPhase === 'done' ? <FontAwesomeIcon icon={faCheck} className="text-lg" /> : statusPhase === 'downloading' ? <FontAwesomeIcon icon={faDownload} className="text-lg" /> : 'דוח 1'}
            </button>
          </div>
          {statusUpdatedAt && formatUpdatedAt(statusUpdatedAt) !== '' && (
            <p className="m-0 -mt-2 text-xs text-emerald-700">עודכן ב־<span dir="ltr">{formatUpdatedAt(statusUpdatedAt)}</span></p>
          )}
          {message && <p className="m-0 shrink-0 text-sm font-medium text-red-700">{message}</p>}
          {people.length === 0 ? (
            <p className="m-0 text-sm text-emerald-800">אין משתמשים</p>
          ) : shown.length === 0 ? (
            <p className="m-0 text-sm text-emerald-800">אין תוצאות</p>
          ) : (
            <ul className="grid min-h-0 flex-1 grid-cols-3 content-start items-start gap-3 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
              {shown.map((person) => (
                <UserCard
                  key={person.name}
                  person={person}
                  selected={selected.has(person.name)}
                  onSelect={() => choose(person.name)}
                />
              ))}
            </ul>
          )}
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => { void onFile(event) }}
      />
      <input
        ref={statusFileRef}
        type="file"
        accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => { void onStatusFile(event) }}
      />
      {editing && (
        <PopupComponent title={editing === 'new' ? 'הוספה' : 'עדכון'} onClose={() => { if (pending) return; setFormError(null); setEditing(null) }}>
          <form onSubmit={(event) => { void save(event) }} className="flex flex-col gap-3">
            <h2 className="m-0 text-base font-semibold text-emerald-950">{editing === 'new' ? 'הוספה' : 'עדכון'}</h2>
            <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
              שם
              <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} disabled={pending} />
            </label>
            <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
              דרגה
              <select className={fieldClass} value={rank} onChange={(event) => setRank(event.target.value)} disabled={pending}>
                <option value="">ללא דרגה</option>
                {(rank && !ranks.includes(rank) ? [rank, ...ranks] : ranks).map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <fieldset className="flex flex-col gap-2 border-0 p-0">
              <legend className="text-sm font-medium text-emerald-900">הכשרות</legend>
              {catalog.length === 0 ? (
                <p className="m-0 text-sm text-emerald-800">אין הכשרות</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {catalog.map((item) => (
                    <button key={item} type="button" disabled={pending} onClick={() => toggleQualification(item)} className={choiceClass(qualifications.includes(item))}>
                      {item}
                    </button>
                  ))}
                </div>
              )}
            </fieldset>
            {Object.keys(days).length > 0 && (
              <fieldset className="flex flex-col gap-2 border-0 p-0">
                <legend className="text-sm font-medium text-emerald-900">ימים</legend>
                <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
                  {Object.keys(days).sort().map((day) => (
                    <div key={day} className="flex items-center justify-between gap-2">
                      <span className="text-sm text-emerald-950" dir="ltr">{showDate(day)}</span>
                      <div className="flex gap-1">
                        <button type="button" disabled={pending} onClick={() => setDay(day, 'miluim')} className={choiceClass(days[day] === 'miluim')}>מילואים</button>
                        <button type="button" disabled={pending} onClick={() => setDay(day, 'home')} className={choiceClass(days[day] === 'home')}>בית</button>
                      </div>
                    </div>
                  ))}
                </div>
              </fieldset>
            )}
            {formError && <p className="m-0 text-sm font-medium text-red-700">{formError}</p>}
            <Button type="submit" disabled={pending || name.trim() === ''}>
              {pending ? 'שומר...' : 'שמירה'}
            </Button>
          </form>
        </PopupComponent>
      )}
    </div>
  )
}
