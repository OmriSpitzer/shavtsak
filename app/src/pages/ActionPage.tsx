import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { Button } from '../components/ButtonComponent.tsx'
import { SectionMain } from '../components/SectionMain.tsx'
import { SectionTitle } from '../components/SectionTitle.tsx'
import { useUser } from '../contexts/userContext.tsx'
import { stubPayload, type ActionModal } from '../stub/payload.ts'
import { ACTIONS, ACTION_TITLES } from './actions.ts'

const STUB_WAIT_MS = 700

const FIELDS: Record<ActionModal, { name: string; label: string }[]> = {
  personalSettings: [{ name: 'name', label: 'שם' }],
  ownSchedule: [{ name: 'note', label: 'הערה' }],
  scheduleChange: [{ name: 'change', label: 'פירוט השינוי' }],
  type1Management: [{ name: 'name', label: 'שם' }],
  excelImport: [{ name: 'file', label: 'שם הקובץ' }],
  jobs: [{ name: 'job', label: 'שם התפקיד' }],
  transitionHours: [
    { name: 'minimumHour', label: 'שעת מינימום' },
    { name: 'latestHour', label: 'שעה אחרונה' },
  ],
  scheduleRun: [{ name: 'note', label: 'הערה' }],
  type2Approval: [{ name: 'identifier', label: 'מזהה' }],
}

const SUBMIT_LABEL: Record<ActionModal, string> = {
  personalSettings: 'שמירה',
  ownSchedule: 'רענון',
  scheduleChange: 'שליחה',
  type1Management: 'שמירה',
  excelImport: 'ייבוא',
  jobs: 'שמירה',
  transitionHours: 'שמירה',
  scheduleRun: 'הרצה',
  type2Approval: 'אישור',
}

type Phase = 'idle' | 'waiting' | 'failed' | 'saved'

export function ActionPage() {
  const { actionId } = useParams()
  return <ActionForm key={actionId} />
}

function ActionForm() {
  const { actionId } = useParams()
  const navigate = useNavigate()
  const { user } = useUser()
  const { schedule } = stubPayload.interface
  const action = ACTIONS.find((item) => item.id === actionId)
  const [values, setValues] = useState<Record<string, string>>({})
  const [phase, setPhase] = useState<Phase>('idle')

  useEffect(() => {
    if (phase !== 'waiting' || !action) return

    const timer = window.setTimeout(() => {
      const failed = Object.values(values).some((value) => value.trim() === '0')
      setPhase(failed ? 'failed' : 'saved')
    }, STUB_WAIT_MS)

    return () => window.clearTimeout(timer)
  }, [phase, values, action])

  if (!user || !action || user.type < action.minType) {
    return <Navigate to="/" replace />
  }

  const fields = FIELDS[action.id]
  const ownSlots = schedule.filter((slot) => slot.memberName === user.name)

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (phase === 'waiting') return
    setPhase('waiting')
  }

  function close() {
    navigate('/')
  }

  return (
    <div className="flex flex-col gap-4">
      <SectionTitle title={ACTION_TITLES[action.id]} />
      <SectionMain>
        {action.id === 'ownSchedule' && (
          <ul className="flex flex-col gap-2 text-sm text-emerald-900">
            {ownSlots.map((slot) => (
              <li key={`${slot.day}-${slot.startHour}`}>
                {slot.jobName} · {slot.day} · <span dir="ltr">{slot.startHour}–{slot.endHour}</span>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          {fields.map((field) => (
            <label key={field.name} className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
              {field.label}
              <input
                name={field.name}
                value={values[field.name] ?? ''}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.name]: event.target.value }))
                }
                className="rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-base text-emerald-950 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              />
            </label>
          ))}
          {phase === 'waiting' && <p className="text-sm font-medium text-emerald-800">ממתין</p>}
          {phase === 'failed' && <p className="text-sm font-medium text-emerald-950">הפעולה נכשלה</p>}
          {phase === 'saved' && <p className="text-sm font-medium text-emerald-800">נשמר</p>}
          <Button type="submit" disabled={phase === 'waiting'}>
            {action.id === 'type2Approval' ? 'אישור' : SUBMIT_LABEL[action.id]}
          </Button>
          {action.id === 'type2Approval' && (
            <Button type="submit" disabled={phase === 'waiting'}>
              הסרה
            </Button>
          )}
          <Button type="button" onClick={close}>
            סגירה
          </Button>
        </form>
      </SectionMain>
    </div>
  )
}
