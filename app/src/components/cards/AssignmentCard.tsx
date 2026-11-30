import type { ManagedAssignment } from '@shared/systemTypes.tsx'

export function AssignmentCard({ assignment }: { assignment: ManagedAssignment }) {
  return (
    <article className="rounded-2xl border border-emerald-100 bg-emerald-50/70 px-3 py-3">
      <p className="font-medium text-emerald-950">{assignment.jobName || 'שיבוץ'}</p>
      <p className="mt-1 text-sm text-emerald-800">{assignment.day}</p>
      <p className="mt-1 text-sm text-emerald-800">
        <span dir="ltr">{assignment.startHour}–{assignment.endHour}</span>
      </p>
      <p className="mt-1 text-sm text-emerald-900">{assignment.done ? 'בוצע' : 'לא בוצע'}</p>
    </article>
  )
}
