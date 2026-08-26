import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const toneClasses: Record<string, string> = {
  neutral: 'bg-[var(--color-surface-2)] text-[var(--color-text-dim)] border-[var(--color-border)]',
  critical: 'bg-[var(--color-critical)]/15 text-[var(--color-critical)] border-[var(--color-critical)]/40',
  high: 'bg-[var(--color-high)]/15 text-[var(--color-high)] border-[var(--color-high)]/40',
  medium: 'bg-[var(--color-medium)]/15 text-[var(--color-medium)] border-[var(--color-medium)]/40',
  low: 'bg-[var(--color-low)]/15 text-[var(--color-low)] border-[var(--color-low)]/40',
  success: 'bg-[var(--color-low)]/15 text-[var(--color-low)] border-[var(--color-low)]/40',
  warning: 'bg-[var(--color-high)]/15 text-[var(--color-high)] border-[var(--color-high)]/40',
  danger: 'bg-[var(--color-critical)]/15 text-[var(--color-critical)] border-[var(--color-critical)]/40',
  info: 'bg-[var(--color-primary)]/15 text-[var(--color-primary)] border-[var(--color-primary)]/40',
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: keyof typeof toneClasses; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide',
        toneClasses[tone],
        className
      )}
    >
      {children}
    </span>
  )
}

export function urgencyTone(urgency: string): keyof typeof toneClasses {
  switch (urgency) {
    case 'CRITICAL':
      return 'critical'
    case 'HIGH':
      return 'high'
    case 'MEDIUM':
      return 'medium'
    case 'LOW':
      return 'low'
    default:
      return 'neutral'
  }
}

export function slaResultTone(result: string): keyof typeof toneClasses {
  switch (result) {
    case 'MET':
      return 'success'
    case 'AT_RISK':
      return 'warning'
    case 'BREACHED':
      return 'danger'
    case 'QUEUED':
    case 'UNASSIGNED':
      return 'medium'
    default:
      return 'neutral'
  }
}
