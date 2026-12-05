import { faPen, faTrash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { WEEKDAY_LABELS, type MissionRecord } from '@shared/systemTypes.tsx'

function showDate(value: string): string {
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return value
  return `${day}.${month}.${year}`
}

export function JobCard({
  job,
  onEdit,
  onDelete,
}: {
  job: MissionRecord
  onEdit: () => void
  onDelete: () => void
}) {
  const [open, setOpen] = useState(false)
  const days = job.weekdays.map((day) => WEEKDAY_LABELS[day]).join(' ')

  return (
    <li className={`flex items-start rounded-3xl border shadow-sm shadow-emerald-900/5 ${open ? 'border-emerald-200 bg-emerald-100' : 'border-emerald-100 bg-white'}`}>
      <div className="min-w-0 flex-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full flex-col gap-1 px-4 py-4 text-start"
      >
        <p className="font-semibold text-emerald-950">{job.name}</p>
        <p className="flex items-center gap-x-2 whitespace-nowrap text-sm text-emerald-800">
          <span dir="ltr">{job.startHour}–{job.endHour}</span>
          <span>{job.requiredMembers} נדרשים</span>
        </p>
      </button>
      {open && (
        <div className="flex flex-col gap-2 border-t border-emerald-100 px-4 py-4 text-sm text-emerald-900">
          <p className="m-0">
            תקופה <span dir="ltr">{showDate(job.startDate)}–{showDate(job.endDate)}</span>
          </p>
          <p className="m-0">ימים {days}</p>
          <p className="m-0">{job.minRank}–{job.maxRank}</p>
          <p className="m-0">{job.qualifications.length > 0 ? job.qualifications.join(', ') : 'ללא הכשרות'}</p>
          <p className="m-0">{job.requireBreak ? 'דורש הפסקה' : 'ללא הפסקה'}</p>
        </div>
      )}
      </div>
      <div className="flex shrink-0 items-center gap-1 py-4 pe-3">
        <button
          type="button"
          aria-label="עדכון"
          onClick={onEdit}
          className="flex size-8 items-center justify-center rounded-xl text-emerald-800 hover:bg-emerald-50"
        >
          <FontAwesomeIcon icon={faPen} />
        </button>
        <button
          type="button"
          aria-label="מחיקה"
          onClick={onDelete}
          className="flex size-8 items-center justify-center rounded-xl text-red-700 hover:bg-red-50"
        >
          <FontAwesomeIcon icon={faTrash} />
        </button>
      </div>
    </li>
  )
}
