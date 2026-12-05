import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export type ActionTone = 'primary' | 'muted' | 'danger'

export type BarAction = {
  key: string
  label: string
  icon: IconDefinition
  tone?: ActionTone
  disabled?: boolean
  pressed?: boolean
  busy?: boolean
  onClick: () => void
}

type BarView = {
  actions: BarAction[]
  notice?: ReactNode
}

type ActionBarContextValue = {
  view: BarView
  setView: (view: BarView) => void
}

const ActionBarContext = createContext<ActionBarContextValue | null>(null)

let barVersion = 0

const TONE_CLASS: Record<ActionTone, string> = {
  primary: 'text-emerald-700',
  muted: 'text-stone-400',
  danger: 'text-red-600',
}

const PRESSED_CLASS: Record<ActionTone, string> = {
  primary: 'bg-emerald-50',
  muted: 'bg-stone-100',
  danger: 'bg-red-50',
}

export function ActionBarProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<BarView>({ actions: [] })
  const value = useMemo(() => ({ view, setView }), [view])
  return <ActionBarContext.Provider value={value}>{children}</ActionBarContext.Provider>
}

export function useActionBarState(): BarView {
  return useContext(ActionBarContext)?.view ?? { actions: [] }
}

function actionSignature(actions: BarAction[], mark: string): string {
  const rows = actions.map((action) => [
    action.key,
    action.label,
    action.tone ?? '',
    action.disabled ? '1' : '0',
    action.pressed ? '1' : '0',
    action.busy ? '1' : '0',
    action.icon.iconName,
  ].join(':'))
  return `${mark}|${rows.join(';')}`
}

export function useBarActions(actions: BarAction[], notice?: ReactNode, mark = '') {
  const setView = useContext(ActionBarContext)?.setView
  const live = useRef({ actions, notice })
  live.current = { actions, notice }
  const sign = actionSignature(actions, mark)

  useLayoutEffect(() => {
    if (!setView) return undefined
    const mine = ++barVersion
    const current = live.current
    setView({
      notice: current.notice,
      actions: current.actions.map((action) => ({
        ...action,
        onClick: () => {
          live.current.actions.find((item) => item.key === action.key)?.onClick()
        },
      })),
    })
    return () => {
      if (barVersion === mine) setView({ actions: [] })
    }
  }, [setView, sign])
}

export function ActionBar({ actions, notice }: { actions: BarAction[], notice?: ReactNode }) {
  if (actions.length === 0) return null

  return (
    <div className="shrink-0 rounded-[1.75rem] bg-white px-2 py-3 shadow-lg shadow-emerald-900/10">
      {notice}
      <div className="flex items-start">
        {actions.map((action) => {
          const tone = action.tone ?? 'primary'
          return (
            <button
              key={action.key}
              type="button"
              aria-pressed={action.pressed}
              aria-busy={action.busy}
              disabled={action.disabled}
              onClick={action.onClick}
              className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl px-0.5 py-1 text-center text-[10px] font-medium leading-tight disabled:opacity-40 ${TONE_CLASS[tone]} ${action.pressed ? PRESSED_CLASS[tone] : ''}`}
            >
              <FontAwesomeIcon icon={action.icon} className="text-lg" />
              <span>{action.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
