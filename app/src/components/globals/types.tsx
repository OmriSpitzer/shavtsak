import type { ReactNode } from 'react'

// Navigation Bar entry
export type NavbarEntry = {
    key: string
    label?: string
    icon?: ReactNode
    onClick?: () => void
    goto: string
}