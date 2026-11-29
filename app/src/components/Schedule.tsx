import { useState, useEffect } from 'react'
import { getSchedule } from '../../services/scheduleService.tsx'
import { type ScheduleData } from '@shared/systemTypes.tsx'

// Schedule component
const Schedule = ({ isCalendar = false }: { isCalendar?: boolean }) => {
    const [schedule, setSchedule] = useState<ScheduleData | null>(null)

    useEffect(() => {
      let active = true
  
      // Get the schedule from the API
      void getSchedule().then((cached) => {
        if (!active || !cached) return
        setSchedule(cached)
      })
      return () => {
        active = false
      }
    }, [])

  return (
    <>
      {isCalendar ? (
        <div>
          <h1>Calendar</h1>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {schedule?.slots.map((slot) => (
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
      )}
    </>
  )
}

export default Schedule