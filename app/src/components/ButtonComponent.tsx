import type { ButtonHTMLAttributes } from 'react'

const VARIANTS = {
  primary:
    'rounded-2xl bg-emerald-600 px-4 py-3 text-base font-medium text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-500 disabled:opacity-50',
  muted:
    'rounded-2xl bg-stone-300 px-2 py-3 text-xs font-medium text-stone-600 transition hover:bg-stone-400',
  danger:
    'rounded-2xl bg-red-600 px-4 py-3 text-base font-medium text-white shadow-lg shadow-red-600/20 transition hover:bg-red-500 disabled:opacity-50',
}

export function Button({
  className = '',
  variant = 'primary',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  return <button className={`${VARIANTS[variant]} ${className}`} {...props} />
}
