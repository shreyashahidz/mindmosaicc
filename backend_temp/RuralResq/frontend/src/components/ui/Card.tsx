import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-2xl glass-card', className)}
      {...props}
    />
  )
}

export function CardHeader({ title, right, subtitle }: { title: ReactNode; right?: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-2 border-b border-[var(--color-border)] px-4 py-3">
      <div>
        <h3 className="text-sm font-semibold text-[var(--color-text)]">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-[var(--color-text-dim)]">{subtitle}</p>}
      </div>
      {right}
    </div>
  )
}

export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-4 py-3', className)} {...props} />
}
