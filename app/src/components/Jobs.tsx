import { faCalendar, faPen, faPlus, faSquareCheck, faTrash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  WEEKDAYS,
  WEEKDAY_LABELS,
  type JobRecord,
  type MissionRecord,
  type QualificationRecord,
  type RankRecord,
  type Weekday,
} from '@shared/systemTypes.tsx'
import { getFairnessTable } from '../../services/scheduleService.tsx'
import { useBarActions, type BarAction } from './ActionBar.tsx'
import { Button } from './ButtonComponent.tsx'
import { JobCard } from './cards/JobCard.tsx'
import { Loader } from './Loader.tsx'
import { PopupComponent } from './PopupComponent.tsx'
import { TimeSwipe } from './TimeSwipe.tsx'
import { createJob, deleteJob, listJobs, listQualifications, listRanks, updateJob } from '../../services/jobService.tsx'

const fieldClass = 'rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-base text-emerald-950 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100'

function choiceClass(selected: boolean): string {
  return `rounded-2xl border px-3 py-2 text-sm font-medium transition ${selected ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-emerald-200 bg-white text-emerald-900'}`
}


function digitsFromIso(value: string): string {
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return ''
  return `${day}${month}${year}`
}

function isoFromDigits(digits: string): string {
  if (digits.length !== 8) return ''
  const day = Number(digits.slice(0, 2))
  const month = Number(digits.slice(2, 4))
  const year = Number(digits.slice(4, 8))
  const parsed = new Date(year, month - 1, day)
  if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) return ''
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function DateField({
  value,
  min,
  max,
  onChange,
}: {
  value: string
  min?: string
  max?: string
  onChange: (value: string) => void
}) {
  const [digits, setDigits] = useState(() => digitsFromIso(value))

  useEffect(() => {
    setDigits((current) => isoFromDigits(current) === value ? current : digitsFromIso(value))
  }, [value])

  const write = (next: string) => {
    setDigits(next)
    const iso = isoFromDigits(next)
    if (iso !== value) onChange(iso)
  }

  const formatted = [
    digits.slice(0, 2),
    digits.slice(2, 4),
    digits.slice(4, 8),
  ].filter(Boolean).join('/')

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (/^\d$/.test(event.key)) {
      event.preventDefault()
      write((digits + event.key).slice(0, 8))
    } else if (event.key === 'Backspace') {
      event.preventDefault()
      write(digits.slice(0, -1))
    } else if (event.key.length === 1) {
      event.preventDefault()
    }
  }

  return (
    <div className="relative flex items-center">
      <input
        type="text"
        inputMode="numeric"
        placeholder="dd/mm/yyyy"
        value={formatted}
        onKeyDown={handleKeyDown}
        onChange={() => {}}
        className={`${fieldClass} w-full pr-12`}
        aria-label="תאריך בפורמט יום/חודש/שנה"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute right-4 text-sm text-emerald-700"
      >
        <FontAwesomeIcon icon={faCalendar} />
      </span>
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(event) => {
          const next = event.target.value
          setDigits(digitsFromIso(next))
          onChange(next)
        }}
        aria-label="בחירת תאריך מהלוח"
        className="absolute right-0 h-full w-12 cursor-pointer opacity-0"
      />
    </div>
  )
}

export function Jobs() {
  const [jobs, setJobs] = useState<MissionRecord[] | null>(null)
  const [roles, setRoles] = useState<JobRecord[]>([])
  const [ranks, setRanks] = useState<RankRecord[]>([])
  const [catalog, setCatalog] = useState<QualificationRecord[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [editing, setEditing] = useState<MissionRecord | 'new' | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [infoId, setInfoId] = useState<string | null>(null)
  const [deleteStep, setDeleteStep] = useState<0 | 1>(0)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<{ text: string, tone: 'ok' | 'error' } | null>(null)
  const [name, setName] = useState('')
  const [jobId, setJobId] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [weekdays, setWeekdays] = useState<Weekday[]>([...WEEKDAYS])
  const [minMembers, setMinMembers] = useState('1')
  const [maxMembers, setMaxMembers] = useState('1')
  const [startHour, setStartHour] = useState('08:00')
  const [endHour, setEndHour] = useState('16:00')
  const [minRank, setMinRank] = useState('')
  const [maxRank, setMaxRank] = useState('')
  const [qualifications, setQualifications] = useState<string[]>([])
  const [requireBreak, setRequireBreak] = useState(true)
  const [preferLastPatrol, setPreferLastPatrol] = useState(false)

  const load = useCallback(async () => {
    try {
      const [nextJobs, nextCatalog, nextRanks, nextRoles] = await Promise.all([
        listJobs(),
        listQualifications(),
        listRanks(),
        getFairnessTable().then((table) => table.jobs).catch(() => [] as JobRecord[]),
      ])
      setJobs(nextJobs)
      setCatalog(nextCatalog)
      setRanks(nextRanks)
      setRoles(nextRoles)
      setMinRank((current) => current || nextRanks[0]?.name || '')
      setMaxRank((current) => current || nextRanks[nextRanks.length - 1]?.name || nextRanks[0]?.name || '')
      setMessage(null)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'טעינת המשימות נכשלה')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const resetForm = () => {
    setName('')
    setJobId('')
    setStartDate('')
    setEndDate('')
    setWeekdays([...WEEKDAYS])
    setMinMembers('1')
    setMaxMembers('1')
    setStartHour('08:00')
    setEndHour('16:00')
    setMinRank(ranks[0]?.name || '')
    setMaxRank(ranks[ranks.length - 1]?.name || ranks[0]?.name || '')
    setQualifications([])
    setRequireBreak(true)
    setPreferLastPatrol(false)
    setFormError(null)
  }

  const rankOrder = (name: string): number => {
    const found = ranks.find((rank) => rank.name === name)
    return found ? found.rankId : Number.POSITIVE_INFINITY
  }

  const openCreate = () => {
    resetForm()
    setNotice(null)
    setDeleteStep(0)
    setEditing('new')
  }

  const openEdit = (job: MissionRecord) => {
    setName(job.name)
    setJobId(job.jobId)
    setStartDate(job.startDate)
    setEndDate(job.endDate)
    setWeekdays(WEEKDAYS.filter((day) => job.weekdays.includes(day)))
    setMinMembers(String(job.minMembers))
    setMaxMembers(String(job.maxMembers))
    setStartHour(job.startHour)
    setEndHour(job.endHour)
    setMinRank(job.minRank)
    setMaxRank(job.maxRank)
    setQualifications([...job.qualifications])
    setRequireBreak(job.requireBreak)
    setPreferLastPatrol(job.preferLastPatrol === true)
    setFormError(null)
    setNotice(null)
    setDeleteStep(0)
    setEditing(job)
  }

  const choose = (id: string) => {
    setNotice(null)
    setDeleteStep(0)
    setInfoId((current) => current === id ? null : id)
    if (selecting) {
      const next = new Set(selected)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      if (editing && editing !== 'new' && (next.size !== 1 || !next.has(editing.id))) setEditing(null)
      setSelected(next)
      return
    }
    if (editing && editing !== 'new' && editing.id !== id) setEditing(null)
    setSelected(new Set([id]))
  }

  const toggleWeekday = (day: Weekday) => {
    setWeekdays((current) => (
      current.includes(day) ? current.filter((item) => item !== day) : [...current, day]
    ))
  }

  const toggleQualification = (qualification: string) => {
    setQualifications((current) => (
      current.includes(qualification)
        ? current.filter((item) => item !== qualification)
        : [...current, qualification]
    ))
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editing) return
    if (name.trim() === '') {
      setFormError('שם חסר')
      return
    }
    if (jobId.trim() === '') {
      setFormError('תפקיד חסר')
      return
    }
    if (startDate === '' || endDate === '') {
      setFormError('תקופה חסרה')
      return
    }
    if (endDate < startDate) {
      setFormError('תאריך הסיום לפני תאריך ההתחלה')
      return
    }
    if (weekdays.length === 0) {
      setFormError('יש לבחור יום')
      return
    }
    const minimum = Number(minMembers)
    const maximum = Number(maxMembers)
    if (!Number.isInteger(minimum) || minimum < 1 || !Number.isInteger(maximum) || maximum < minimum) {
      setFormError('מספר הנדרשים אינו תקין')
      return
    }
    if (rankOrder(minRank) > rankOrder(maxRank)) {
      setFormError('הדרגה המזערית גבוהה מהמרבית')
      return
    }
    const payload = {
      name: name.trim(),
      jobId: jobId.trim(),
      startDate,
      endDate,
      weekdays: WEEKDAYS.filter((day) => weekdays.includes(day)),
      minMembers: minimum,
      maxMembers: maximum,
      startHour,
      endHour,
      minRank,
      maxRank,
      qualifications: catalog.map((item) => item.name).filter((item) => qualifications.includes(item)),
      requireBreak,
      preferLastPatrol,
    }
    setPending(true)
    setFormError(null)
    try {
      if (editing === 'new') await createJob(payload)
      else await updateJob(editing.id, payload)
      setEditing(null)
      resetForm()
      await load()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : editing === 'new' ? 'יצירת המשימה נכשלה' : 'עדכון המשימה נכשל')
    } finally {
      setPending(false)
    }
  }

  const confirmDelete = async () => {
    if (pending || selected.size === 0) return
    const ids = (jobs ?? []).filter((job) => selected.has(job.id)).map((job) => job.id)
    if (ids.length === 0) return
    setPending(true)
    setNotice(null)
    const removed: string[] = []
    try {
      for (const id of ids) {
        await deleteJob(id)
        removed.push(id)
      }
      setDeleteStep(0)
      setSelecting(false)
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'המחיקה נכשלה', tone: 'error' })
    } finally {
      setSelected((current) => {
        const next = new Set(current)
        for (const id of removed) next.delete(id)
        return next
      })
      setInfoId((current) => current && removed.includes(current) ? null : current)
      if (editing !== null && editing !== 'new' && removed.includes(editing.id)) {
        setEditing(null)
        resetForm()
      }
      setPending(false)
      if (removed.length > 0) await load()
    }
  }

  const deleteQuestion = selected.size === 1 ? 'למחוק משימה אחת?' : `למחוק ${selected.size} משימות?`
  const chosen = jobs?.find((job) => selected.has(job.id))
  const editingMission = editing !== null && editing !== 'new'
  const actions: BarAction[] = [
    {
      key: 'add',
      label: 'הוספה',
      icon: faPlus,
      tone: 'primary',
      disabled: pending,
      pressed: editing === 'new',
      onClick: openCreate,
    },
    {
      key: 'select',
      label: 'בחירה',
      icon: faSquareCheck,
      tone: 'primary',
      disabled: pending,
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
      tone: editingMission || selected.size === 1 ? 'primary' : 'muted',
      disabled: pending || selected.size !== 1,
      pressed: editingMission,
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
      disabled: selected.size === 0 || pending,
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
  useBarActions(jobs ? actions : [], barNotice, `${pending}-${editing === 'new'}-${editing !== null}-${deleteStep}-${selecting}-${selected.size}-${notice?.text ?? ''}`)

  if (!jobs) {
    return message
      ? <p className="m-0 text-sm text-emerald-800">{message}</p>
      : <div className="flex min-h-0 flex-1 items-center justify-center"><Loader /></div>
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {message && <p className="m-0 shrink-0 text-sm font-medium text-red-700">{message}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {jobs.length === 0 ? (
        <p className="m-0 text-sm text-emerald-800">אין משימות</p>
      ) : (
        <ul className="grid grid-cols-4 items-start gap-3">
          {jobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              roleName={roles.find((role) => role.id === job.jobId)?.name ?? ''}
              selected={selected.has(job.id)}
              open={infoId === job.id}
              onSelect={() => choose(job.id)}
            />
          ))}
        </ul>
      )}
      </div>
      {editing && (
        <PopupComponent title={editing === 'new' ? 'הוספה' : 'עדכון'} onClose={() => { if (pending) return; setFormError(null); setEditing(null) }}>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <h2 className="m-0 text-base font-semibold text-emerald-950">{editing === 'new' ? 'הוספה' : 'עדכון'}</h2>
          <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
            שם
            <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} disabled={pending} />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
            תפקיד
            <select className={fieldClass} value={jobId} onChange={(event) => setJobId(event.target.value)} disabled={pending}>
              <option value="">בחירה</option>
              {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
              מתאריך
              <DateField value={startDate} max={endDate || undefined} onChange={setStartDate} />
            </label>
            <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
              עד
              <DateField value={endDate} min={startDate || undefined} onChange={setEndDate} />
            </label>
          </div>
          <fieldset className="flex flex-col gap-2 border-0 p-0">
            <legend className="text-sm font-medium text-emerald-900">ימים</legend>
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAYS.map((day) => {
                const selected = weekdays.includes(day)
                return (
                  <label key={day} className={`${choiceClass(selected)} flex items-center justify-center px-0`}>
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={selected}
                      disabled={pending}
                      onChange={() => toggleWeekday(day)}
                    />
                    {WEEKDAY_LABELS[day]}
                  </label>
                )
              })}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
              מינימום
              <input className={fieldClass} inputMode="numeric" value={minMembers} onChange={(event) => setMinMembers(event.target.value)} disabled={pending} />
            </label>
            <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
              מקסימום
              <input className={fieldClass} inputMode="numeric" value={maxMembers} onChange={(event) => setMaxMembers(event.target.value)} disabled={pending} />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex min-w-0 flex-col gap-2 text-sm font-medium text-emerald-900">
              התחלה
              <TimeSwipe compact value={startHour} disabled={pending} onChange={setStartHour} />
            </div>
            <div className="flex min-w-0 flex-col gap-2 text-sm font-medium text-emerald-900">
              סיום
              <TimeSwipe compact value={endHour} disabled={pending} onChange={setEndHour} />
            </div>
          </div>
          <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
            דרגה מזערית
            <select className={fieldClass} value={minRank} onChange={(event) => setMinRank(event.target.value)} disabled={pending}>
              {ranks.map((rank) => <option key={rank.id} value={rank.name}>{rank.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
            דרגה מרבית
            <select className={fieldClass} value={maxRank} onChange={(event) => setMaxRank(event.target.value)} disabled={pending}>
              {ranks.map((rank) => <option key={rank.id} value={rank.name}>{rank.name}</option>)}
            </select>
          </label>
          <fieldset className="flex flex-col gap-2 border-0 p-0">
            <legend className="text-sm font-medium text-emerald-900">הכשרות</legend>
            {catalog.length === 0 ? (
              <p className="m-0 text-sm text-emerald-800">אין הכשרות</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {catalog.map((item) => {
                  const selected = qualifications.includes(item.name)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      disabled={pending}
                      onClick={() => toggleQualification(item.name)}
                      className={choiceClass(selected)}
                    >
                      {item.name}
                    </button>
                  )
                })}
              </div>
            )}
          </fieldset>
          <label className="flex items-center gap-3 text-sm font-medium text-emerald-900">
            <input
              type="checkbox"
              className="size-5 accent-emerald-600"
              checked={requireBreak}
              disabled={pending}
              onChange={(event) => setRequireBreak(event.target.checked)}
            />
            דורש הפסקה
          </label>
          <label className="flex items-center gap-3 text-sm font-medium text-emerald-900">
            <input
              type="checkbox"
              className="size-5 accent-emerald-600"
              checked={preferLastPatrol}
              disabled={pending}
              onChange={(event) => setPreferLastPatrol(event.target.checked)}
            />
            על בסיס סיור שירד
          </label>
          {formError && <p className="m-0 text-xs font-medium text-red-700">{formError}</p>}
          <Button type="submit" disabled={pending}>
            {pending ? 'שומר...' : 'שמירה'}
          </Button>
        </form>
        </PopupComponent>
      )}
    </div>
  )
}
