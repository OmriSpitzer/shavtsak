import { faCalendar, faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  RANKS,
  WEEKDAYS,
  WEEKDAY_LABELS,
  type MissionRecord,
  type QualificationRecord,
  type Rank,
  type Weekday,
} from '@shared/systemTypes.tsx'
import { useBarActions } from './ActionBar.tsx'
import { Button } from './ButtonComponent.tsx'
import { JobCard } from './cards/JobCard.tsx'
import { PopupComponent } from './PopupComponent.tsx'
import { TimeSwipe } from './TimeSwipe.tsx'
import { createJob, deleteJob, listJobs, listQualifications, updateJob } from '../../services/jobService.tsx'

const fieldClass = 'rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-base text-emerald-950 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100'

function choiceClass(selected: boolean): string {
  return `rounded-2xl border px-3 py-2 text-sm font-medium transition ${selected ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-emerald-200 bg-white text-emerald-900'}`
}

function displayDate(value: string): string {
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return ''
  return `${day}/${month}/${year}`
}

function DateField({
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  value: string
  min?: string
  max?: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  const shown = displayDate(value)
  return (
    <div className="relative">
      <div aria-hidden dir="ltr" className={`${fieldClass} flex items-center justify-between ${disabled ? 'opacity-50' : ''}`}>
        <span className={shown ? '' : 'text-stone-400'}>{shown || 'dd/mm/yyyy'}</span>
        <FontAwesomeIcon icon={faCalendar} className="text-sm text-emerald-700" />
      </div>
      <input
        type="date"
        dir="ltr"
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  )
}

export function Jobs() {
  const [jobs, setJobs] = useState<MissionRecord[] | null>(null)
  const [catalog, setCatalog] = useState<QualificationRecord[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [editing, setEditing] = useState<MissionRecord | 'new' | null>(null)
  const [removing, setRemoving] = useState<MissionRecord | null>(null)
  const [pending, setPending] = useState(false)
  const [name, setName] = useState('')
  const [jobId, setJobId] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [weekdays, setWeekdays] = useState<Weekday[]>([...WEEKDAYS])
  const [requiredMembers, setRequiredMembers] = useState('1')
  const [startHour, setStartHour] = useState('08:00')
  const [endHour, setEndHour] = useState('16:00')
  const [minRank, setMinRank] = useState<Rank>('חייל')
  const [maxRank, setMaxRank] = useState<Rank>('מ״פ')
  const [qualifications, setQualifications] = useState<string[]>([])
  const [requireBreak, setRequireBreak] = useState(true)

  const load = useCallback(async () => {
    try {
      const [nextJobs, nextCatalog] = await Promise.all([listJobs(), listQualifications()])
      setJobs(nextJobs)
      setCatalog(nextCatalog)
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
    setRequiredMembers('1')
    setStartHour('08:00')
    setEndHour('16:00')
    setMinRank('חייל')
    setMaxRank('מ״פ')
    setQualifications([])
    setRequireBreak(true)
    setFormError(null)
  }

  const openCreate = () => {
    resetForm()
    setRemoving(null)
    setEditing('new')
  }

  const openEdit = (job: MissionRecord) => {
    setName(job.name)
    setJobId(job.jobId)
    setStartDate(job.startDate)
    setEndDate(job.endDate)
    setWeekdays(WEEKDAYS.filter((day) => job.weekdays.includes(day)))
    setRequiredMembers(String(job.requiredMembers))
    setStartHour(job.startHour)
    setEndHour(job.endHour)
    setMinRank(job.minRank)
    setMaxRank(job.maxRank)
    setQualifications([...job.qualifications])
    setRequireBreak(job.requireBreak)
    setFormError(null)
    setRemoving(null)
    setEditing(job)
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
    const places = Number(requiredMembers)
    if (!Number.isInteger(places) || places < 1) {
      setFormError('מספר הנדרשים אינו תקין')
      return
    }
    if (RANKS.indexOf(minRank) > RANKS.indexOf(maxRank)) {
      setFormError('הדרגה המזערית גבוהה מהמרבית')
      return
    }
    const payload = {
      name: name.trim(),
      jobId: jobId.trim(),
      startDate,
      endDate,
      weekdays: WEEKDAYS.filter((day) => weekdays.includes(day)),
      requiredMembers: places,
      startHour,
      endHour,
      minRank,
      maxRank,
      qualifications: catalog.map((item) => item.name).filter((item) => qualifications.includes(item)),
      requireBreak,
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
    if (!removing || pending) return
    setPending(true)
    setFormError(null)
    try {
      await deleteJob(removing.id)
      setRemoving(null)
      await load()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'מחיקת המשימה נכשלה')
    } finally {
      setPending(false)
    }
  }

  useBarActions(jobs ? [{
    key: 'add',
    label: 'הוספה',
    icon: faPlus,
    tone: 'primary',
    disabled: pending,
    pressed: editing === 'new',
    onClick: openCreate,
  }] : [], undefined, `${pending}-${editing === 'new'}`)

  if (!jobs) {
    return <p className="m-0 text-sm text-emerald-800">{message ?? 'טוען משימות...'}</p>
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {message && <p className="m-0 shrink-0 text-sm font-medium text-red-700">{message}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {jobs.length === 0 ? (
        <p className="m-0 text-sm text-emerald-800">אין משימות</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} onEdit={() => openEdit(job)} onDelete={() => { setEditing(null); setFormError(null); setRemoving(job) }} />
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
            <input className={fieldClass} value={jobId} onChange={(event) => setJobId(event.target.value)} disabled={pending} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
              מתאריך
              <DateField value={startDate} max={endDate || undefined} onChange={setStartDate} disabled={pending} />
            </label>
            <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
              עד
              <DateField value={endDate} min={startDate || undefined} onChange={setEndDate} disabled={pending} />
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
          <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
            נדרשים
            <input className={fieldClass} inputMode="numeric" value={requiredMembers} onChange={(event) => setRequiredMembers(event.target.value)} disabled={pending} />
          </label>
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
            <select className={fieldClass} value={minRank} onChange={(event) => setMinRank(event.target.value as Rank)} disabled={pending}>
              {RANKS.map((rank) => <option key={rank} value={rank}>{rank}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
            דרגה מרבית
            <select className={fieldClass} value={maxRank} onChange={(event) => setMaxRank(event.target.value as Rank)} disabled={pending}>
              {RANKS.map((rank) => <option key={rank} value={rank}>{rank}</option>)}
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
          {formError && <p className="m-0 text-xs font-medium text-red-700">{formError}</p>}
          <Button type="submit" disabled={pending}>
            {pending ? 'שומר...' : 'שמירה'}
          </Button>
        </form>
        </PopupComponent>
      )}
      {removing && (
        <PopupComponent title="מחיקה" onClose={() => { if (pending) return; setFormError(null); setRemoving(null) }}>
          <div className="flex flex-col gap-3">
            <h2 className="m-0 text-base font-semibold text-emerald-950">מחיקה</h2>
            <p className="m-0 text-sm text-emerald-900">למחוק את {removing.name}?</p>
            {formError && <p className="m-0 text-xs font-medium text-red-700">{formError}</p>}
            <div className="flex gap-2">
              <Button type="button" variant="danger" className="flex-1" disabled={pending} onClick={() => { void confirmDelete() }}>
                {pending ? 'מוחק...' : 'מחיקה'}
              </Button>
              <Button type="button" variant="muted" className="flex-1" disabled={pending} onClick={() => { setFormError(null); setRemoving(null) }}>
                ביטול
              </Button>
            </div>
          </div>
        </PopupComponent>
      )}
    </div>
  )
}
