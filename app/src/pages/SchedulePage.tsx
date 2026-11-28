import { SectionMain } from '../components/SectionMain.tsx'
import { SectionTitle } from '../components/SectionTitle.tsx'
import { stubPayload } from '../stub/payload.ts'

export function SchedulePage() {
  const { schedule, impact } = stubPayload.interface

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
