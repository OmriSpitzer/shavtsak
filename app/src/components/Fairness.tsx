import { useEffect, useRef, useState } from 'react'
import { faCheck, faDownload, faFileExport } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { exportFairnessExcel } from '@shared/excelFuncs.ts'
import { type FairnessTable } from '@shared/systemTypes.tsx'

import { listJobs } from '../../services/jobService.tsx'
import { getFairnessTable, getSchedule } from '../../services/scheduleService.tsx'
import { listUsers } from '../../services/userService.tsx'
import { Loader } from './Loader.tsx'
import { SearchBar } from './SearchBar.tsx'

type ExportPhase = 'idle' | 'downloading' | 'done'

function matchesQuery(row: FairnessTable['rows'][number], query: string): boolean {
  const needle = query.trim()
  if (needle === '') return true
  return row.name.includes(needle)
}

export function Fairness() {
  const [table, setTable] = useState<FairnessTable | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [exportPhase, setExportPhase] = useState<ExportPhase>('idle')
  const exportLock = useRef(false)
  const exportTimer = useRef<number | null>(null)

  useEffect(() => {
    let active = true
    void getFairnessTable().then((loaded) => {
      if (active) setTable(loaded)
    }).catch((error: unknown) => {
      if (!active) return
      setMessage(error instanceof Error ? error.message : 'טעינת טבלת הצדק נכשלה')
      setTable({ jobs: [], rows: [] })
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => () => {
    if (exportTimer.current !== null) window.clearTimeout(exportTimer.current)
  }, [])

  const startExport = () => {
    if (exportLock.current || !table) return
    exportLock.current = true
    setMessage(null)
    setExportPhase('downloading')
    void (async () => {
      try {
        const [directory, missions, schedule] = await Promise.all([listUsers(), listJobs(), getSchedule()])
        const counts = new Map<string, number>()
        for (const slot of schedule.slots) {
          if (!slot.memberId || !slot.jobId) continue
          const key = `${slot.memberId}\0${slot.jobId}`
          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
        exportFairnessExcel(
          directory.users.map((person) => ({
            name: person.name,
            rank: person.rank,
            counts: Object.fromEntries(missions.map((mission) => [mission.id, counts.get(`${person.name}\0${mission.id}`) ?? 0])),
          })),
          missions.map((mission) => ({
            id: mission.id,
            name: mission.name,
            jobId: mission.jobId,
            startHour: mission.startHour,
          })),
          table.jobs,
        )
        setExportPhase('done')
        if (exportTimer.current !== null) window.clearTimeout(exportTimer.current)
        exportTimer.current = window.setTimeout(() => {
          exportTimer.current = null
          exportLock.current = false
          setExportPhase('idle')
        }, 900)
      } catch (error) {
        exportLock.current = false
        setExportPhase('idle')
        setMessage(error instanceof Error ? error.message : 'הייצוא נכשל')
      }
    })()
  }

  if (!table) return <div className="flex min-h-0 flex-1 items-center justify-center"><Loader /></div>

  const shown = table.rows.filter((row) => matchesQuery(row, query))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {message && <p className="m-0 shrink-0 text-sm font-medium text-red-700">{message}</p>}
      <div className="flex shrink-0 items-center gap-2">
        <div className="min-w-0 flex-1">
          <SearchBar value={query} onChange={setQuery} placeholder="חיפוש" />
        </div>
        <button
          type="button"
          aria-label={exportPhase === 'downloading' ? 'מוריד' : exportPhase === 'done' ? 'בוצע' : 'ייצוא'}
          aria-busy={exportPhase === 'downloading'}
          disabled={exportPhase === 'downloading'}
          onClick={startExport}
          className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"
        >
          <FontAwesomeIcon icon={exportPhase === 'done' ? faCheck : exportPhase === 'downloading' ? faDownload : faFileExport} className="text-lg" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
        {shown.length === 0 ? (
          <p className="m-0 text-sm text-emerald-800">אין רשומות בטבלת הצדק</p>
        ) : (
          <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className="sticky top-0 right-0 z-30 border-b border-emerald-100 bg-white px-3 py-2 text-right text-[11px] font-medium text-emerald-800">שם</th>
                {table.jobs.map((job) => (
                  <th key={job.id} className="sticky top-0 z-20 border-b border-emerald-100 bg-white px-3 py-2 text-center text-[11px] font-medium text-emerald-800">{job.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.name}>
                  <th className="sticky right-0 z-10 border-t border-emerald-100 bg-white px-3 py-2 text-right font-semibold text-emerald-950">{row.name}</th>
                  {row.counts.map((count, index) => (
                    <td key={table.jobs[index]?.id ?? index} className="border-t border-emerald-100 px-3 py-2 text-center text-emerald-950">{count}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
