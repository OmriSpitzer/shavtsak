import { useEffect, useState } from 'react'
import { SectionMain } from '../components/SectionMain.tsx'
import { SectionTitle } from '../components/SectionTitle.tsx'
import { getSchedule } from '../../services/scheduleService.tsx'
import { type Impact, type ScheduleSlot } from '../../../shared/systemTypes.tsx'

const EMPTY_IMPACT: Impact = { jobCount: 0, mean: 0, weight: 0, gap: 0 }

export function SchedulePage() {
  const [schedule, setSchedule] = useState<ScheduleSlot[]>([])
  const [impact, setImpact] = useState<Impact>(EMPTY_IMPACT)

  useEffect(() => {
    let active = true
    void getSchedule().then((cached) => {
      if (!active || !cached) return
      setSchedule(cached.slots)
      setImpact(cached.impact)
    })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="flex flex-col gap-4">
      <SectionTitle title="ראשי" />
      <SectionMain>
        <p className="text-sm text-emerald-800">
          ממוצע {impact.mean} · משקל {impact.weight} · פעילויות {impact.jobCount}
        </p>
        <ul className="flex flex-col gap-3">
          {schedule.map((slot) => (
            <li key={`${slot.jobName}-${slot.day}-${slot.startHour}`}>
              <p className="font-semibold text-emerald-950">{slot.jobName}</p>
              <p className="mt-1 text-sm text-emerald-800">{slot.day}</p>
              <p className="mt-1 text-sm text-emerald-800">
                <span dir="ltr">{slot.startHour}–{slot.endHour}</span>
              </p>
              <p className="mt-1 text-sm text-emerald-900">{slot.memberName}</p>
            </li>
          ))}
        </ul>
      </SectionMain>
    </div>
  )
}
