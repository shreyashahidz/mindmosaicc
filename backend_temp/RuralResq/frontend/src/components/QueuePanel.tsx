import { useMemo } from 'react'
import { useAppStore } from '@/store/useAppStore'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Badge, urgencyTone } from '@/components/ui/Badge'

const SEVERITY_RANK: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 }

/** Sorted using the EXACT same priority key the backend uses (including the
 * emergency_id tie-break) so the operator always sees what the algorithm
 * will pop next -- no duplicated/divergent threshold logic. */
export function QueuePanel() {
  const emergencies = useAppStore((s) => s.emergencies)

  const queued = useMemo(() => {
    const list = Object.values(emergencies).filter((e) => e.status === 'QUEUED' || e.status === 'UNASSIGNED')
    return list.sort((a, b) => {
      const sevA = SEVERITY_RANK[a.urgency] ?? 9
      const sevB = SEVERITY_RANK[b.urgency] ?? 9
      if (sevA !== sevB) return sevA - sevB
      if (a.elapsed_wait_s !== b.elapsed_wait_s) return b.elapsed_wait_s - a.elapsed_wait_s
      const deadlineA = a.created_at + a.sla_seconds
      const deadlineB = b.created_at + b.sla_seconds
      if (deadlineA !== deadlineB) return deadlineA - deadlineB
      return a.id - b.id
    })
  }, [emergencies])

  return (
    <Card>
      <CardHeader title="Priority Queue" subtitle={`${queued.length} waiting`} />
      <CardBody className="max-h-64 space-y-2 overflow-y-auto">
        {queued.length === 0 && <p className="text-xs text-[var(--color-text-dim)]">Queue is empty.</p>}
        {queued.map((e, i) => (
          <div key={e.id} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--color-surface-2)] px-3 py-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-[var(--color-text-dim)]">#{i + 1}</span>
                <span className="truncate text-sm text-[var(--color-text)]">{e.patient_name}</span>
                <Badge tone={urgencyTone(e.urgency)}>{e.urgency}</Badge>
              </div>
              {e.reason && <p className="mt-0.5 truncate text-xs text-[var(--color-text-dim)]">{e.reason}</p>}
            </div>
            <span className="shrink-0 text-xs text-[var(--color-text-dim)]">{Math.round(e.elapsed_wait_s)}s waiting</span>
          </div>
        ))}
      </CardBody>
    </Card>
  )
}
