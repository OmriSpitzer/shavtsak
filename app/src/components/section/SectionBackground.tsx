import type { ReactNode } from 'react'

/**
 * Section Background uniform UI container
 * @param {ReactNode} children - The content of the section
 * @param {boolean} fill - Whether the section should fill the available space
 * @param {boolean} row - Whether the section should be displayed in a row
 * @param {boolean} center - Whether the section should be centered
 * @param {boolean} dense - Whether the section should be dense
 * @param {boolean} fullLength - Whether the section should be full length
 */
const SectionBackground = (
  { children, fill = false, row = false, center = false, dense = false, fullLength = true }:
    { children: ReactNode, fill?: boolean, row?: boolean, center?: boolean, dense?: boolean, fullLength?: boolean }
) => {
  const direction = row ? 'flex-row' : 'flex-col'
  const align = center ? 'items-center' : ''
  const pad = dense ? 'gap-1 p-2' : 'gap-4 p-6'
  const size = fill ? 'min-h-0 flex-1 overflow-hidden' : 'shrink-0'
  const length = fullLength ? 'w-full' : 'w-1/2'

  return (
    <div
      className={
        `flex rounded-3xl border border-emerald-100 bg-white shadow-lg shadow-emerald-900/5 
        ${direction} ${align} ${pad} ${size} ${length}`
      }
    >
      {children}
    </div>
  )
}

export default SectionBackground
