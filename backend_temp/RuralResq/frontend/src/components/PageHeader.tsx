import { Link } from 'react-router-dom'
import { SystemStatus } from '@/components/SystemStatus'
import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'

export function PageHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <Link to="/control" className="flex items-center gap-1 text-sm text-[var(--color-text-dim)] hover:text-[var(--color-text)]">
          <ArrowLeft size={15} /> Control Center
        </Link>
        <span className="text-[var(--color-border)]">/</span>
        <h1 className="text-lg font-bold text-[var(--color-text)]">{title}</h1>
      </div>
      <div className="flex items-center gap-3">
        {right}
        <SystemStatus />
      </div>
    </header>
  )
}
