import { useEffect, useState } from 'react'
import { type FairnessTable } from '@shared/systemTypes.tsx'
import { getFairnessTable } from '../../services/scheduleService.tsx'
import { SearchBar } from './SearchBar.tsx'

function matchesQuery(row: FairnessTable['rows'][number], query: string): boolean {
  const needle = query.trim()
  if (needle === '') return true
  return row.name.includes(needle) || row.uId.includes(needle)
}

export function Fairness() {
  const [table, setTable] = useState<FairnessTable | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [query, setQuery] = useState('')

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

  if (!table) return <p className="m-0 text-sm text-emerald-800">טוען...</p>

  const shown = table.rows.filter((row) => matchesQuery(row, query))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {message && <p className="m-0 shrink-0 text-sm font-medium text-red-700">{message}</p>}
      <SearchBar value={query} onChange={setQuery} placeholder="חיפוש" />
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
        {shown.length === 0 ? (
          <p className="m-0 text-sm text-emerald-800">אין רשומות בטבלת הצדק</p>
        ) : (
          <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className="sticky right-0 z-10 bg-white px-3 py-2 text-right text-[11px] font-medium text-emerald-800">שם</th>
                {table.jobs.map((job) => (
                  <th key={job.id} className="px-3 py-2 text-center text-[11px] font-medium text-emerald-800">{job.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.uId}>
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
