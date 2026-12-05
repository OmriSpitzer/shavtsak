import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { faCheck, faDownload, faFileExport, faFileImport, faSquareCheck, faTrash } from '@fortawesome/free-solid-svg-icons'
import { type DirectoryUser } from '@shared/systemTypes.tsx'

import { listQualifications } from '../../services/jobService.tsx'
import { deleteUser, importUsers, listUsers } from '../../services/userService.tsx'
import { useBarActions, type BarAction } from './ActionBar.tsx'
import { UserCard } from './cards/UserCard.tsx'
import { SearchBar } from './SearchBar.tsx'

type FilePhase = 'idle' | 'downloading' | 'done'

function matchesQuery(person: DirectoryUser, query: string) {
  const needle = query.trim()
  if (needle === '') return true
  return [person.name, person.uId].some((field) => field.includes(needle))
}

function qualificationColumns(people: DirectoryUser[], catalog: string[]): string[] {
  const known = new Set(catalog)
  const extra: string[] = []
  for (const person of people) {
    for (const name of person.qualifications) {
      if (!known.has(name) && !extra.includes(name)) extra.push(name)
    }
  }
  extra.sort((left, right) => left.localeCompare(right, 'he'))
  return [...catalog, ...extra]
}

export function Users() {
  const [people, setPeople] = useState<DirectoryUser[] | null>(null)
  const [catalog, setCatalog] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [deleteStep, setDeleteStep] = useState<0 | 1>(0)
  const [pending, setPending] = useState(false)
  const [importPhase, setImportPhase] = useState<FilePhase>('idle')
  const [exportPhase, setExportPhase] = useState<FilePhase>('idle')
  const [notice, setNotice] = useState<{ text: string, tone: 'ok' | 'error' } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const exportLock = useRef(false)
  const timer = useRef<number | null>(null)

  const load = useCallback(async () => {
    try {
      const [nextPeople, nextCatalog] = await Promise.all([listUsers(), listQualifications()])
      setPeople(nextPeople)
      setCatalog(nextCatalog.map((item) => item.name))
      setMessage(null)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'טעינת המשתמשים נכשלה')
    }
  }, [])

  const dropUser = async (uId: string) => {
    setPeople((current) => current?.filter((person) => person.uId !== uId) ?? current)
    setSelected((current) => {
      if (!current.has(uId)) return current
      const next = new Set(current)
      next.delete(uId)
      return next
    })
    await load()
  }

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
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
      // TODO: Upload the Excel file
      const tables: readonly string[][][] = []
      const rows = tables[0]
      if (!rows || rows.length === 0) throw new Error('הקובץ אינו תקין')
      const result = await importUsers(rows)
      setNotice({ text: `נוספו ${result.created} · עודכנו ${result.updated}`, tone: 'ok' })
      finishFile('import')
      await load()
    } catch (error) {
      setImportPhase('idle')
      setNotice({ text: error instanceof Error ? error.message : 'הייבוא נכשל', tone: 'error' })
    }
  }

  const shown = people?.filter((person) => matchesQuery(person, query)) ?? []
  const busy = pending || importPhase === 'downloading' || exportPhase === 'downloading'
  const deleteQuestion = selected.size === 1 ? 'למחוק משתמש אחד?' : `למחוק ${selected.size} משתמשים?`

  const toggleSelected = (uId: string) => {
    const next = new Set(selected)
    if (next.has(uId)) next.delete(uId)
    else next.add(uId)
    if (next.size === 0) setDeleteStep(0)
    setSelected(next)
  }

  const startExport = () => {
    if (exportLock.current || busy) return
    exportLock.current = true
    setNotice(null)
    setDeleteStep(0)
    setImportPhase('idle')
    setExportPhase('downloading')
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      timer.current = null
      try {
        // TODO: Export the users to an Excel file
        finishFile('export')
      } catch {
        exportLock.current = false
        setExportPhase('idle')
        setNotice({ text: 'הייצוא נכשל', tone: 'error' })
      }
    }, 600)
  }

  const confirmDelete = async () => {
    if (pending || selected.size === 0) return
    const ids = (people ?? []).filter((person) => selected.has(person.uId)).map((person) => person.uId)
    if (ids.length === 0) return
    setPending(true)
    setNotice(null)
    const removed: string[] = []
    try {
      for (const uId of ids) {
        await deleteUser(uId)
        removed.push(uId)
      }
      setDeleteStep(0)
      setSelecting(false)
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'המחיקה נכשלה', tone: 'error' })
    } finally {
      setSelected((current) => {
        const next = new Set(current)
        for (const uId of removed) next.delete(uId)
        return next
      })
      setPending(false)
      await load()
    }
  }

  const filePhase = (phase: FilePhase, idle: string) => (
    phase === 'downloading' ? 'מוריד' : phase === 'done' ? 'בוצע' : idle
  )
  const actions: BarAction[] = [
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
      key: 'export',
      label: filePhase(exportPhase, 'ייצוא'),
      icon: exportPhase === 'done' ? faCheck : exportPhase === 'downloading' ? faDownload : faFileExport,
      tone: 'primary',
      disabled: busy,
      pressed: exportPhase !== 'idle',
      busy: exportPhase === 'downloading',
      onClick: startExport,
    },
    {
      key: 'select',
      label: 'בחירה',
      icon: faSquareCheck,
      tone: 'muted',
      disabled: busy,
      pressed: selecting,
      onClick: () => {
        setNotice(null)
        setDeleteStep(0)
        setSelected(new Set())
        setSelecting((current) => !current)
      },
    },
    {
      key: 'delete',
      label: pending ? 'מוחק...' : 'מחיקה',
      icon: faTrash,
      tone: 'danger',
      disabled: !selecting || selected.size === 0 || busy,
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
  useBarActions(people ? actions : [], barNotice, `${deleteStep}-${importPhase}-${exportPhase}-${pending}-${selecting}-${selected.size}-${notice?.text ?? ''}`)
  if (!people) {
    return <p className="m-0 text-sm text-emerald-800">{message ?? 'טוען משתמשים...'}</p>
  }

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
                <UserCard
                  key={person.uId}
                  person={person}
                  selectable={selecting}
                  selected={selected.has(person.uId)}
                  onToggle={() => toggleSelected(person.uId)}
                  onChanged={load}
                  onDeleted={() => dropUser(person.uId)}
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
    </div>
  )
}
