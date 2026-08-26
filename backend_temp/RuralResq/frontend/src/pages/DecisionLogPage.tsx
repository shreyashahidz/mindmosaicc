import { useMemo, useState } from 'react'
import { useAppStore } from '@/store/useAppStore'
import { PageHeader } from '@/components/PageHeader'
import { Badge, slaResultTone, urgencyTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ChevronDown, Download } from 'lucide-react'
import type { Decision, DecisionTraceStep } from '@/lib/types'

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function toCsv(decisions: Decision[]): string {
  const header = ['decision_id', 'emergency_id', 'patient_name', 'emergency_type', 'urgency', 'result', 'assigned_ambulance_id', 'assigned_hospital_id', 'timestamp']
  const rows = decisions.map((d) => header.map((h) => JSON.stringify((d as unknown as Record<string, unknown>)[h] ?? '')).join(','))
  return [header.join(','), ...rows].join('\n')
}

export default function DecisionLogPage() {
  const decisions = useAppStore((s) => s.decisions)
  const [typeFilter, setTypeFilter] = useState('')
  const [urgencyFilter, setUrgencyFilter] = useState('')
  const [resultFilter, setResultFilter] = useState('')
  const [expanded, setExpanded] = useState<number | null>(null)

  const types = useMemo(() => [...new Set(decisions.map((d) => d.emergency_type))], [decisions])

  const filtered = useMemo(
    () =>
      decisions.filter(
        (d) =>
          (!typeFilter || d.emergency_type === typeFilter) &&
          (!urgencyFilter || d.urgency === urgencyFilter) &&
          (!resultFilter || d.result === resultFilter)
      ),
    [decisions, typeFilter, urgencyFilter, resultFilter]
  )

  const selectClass =
    'rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] px-2.5 py-1.5 text-xs text-[var(--color-text)]'

  return (
    <div className="min-h-screen bg-[var(--color-bg)] p-4">
      <PageHeader
        title="Decision Log"
        right={
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => download('decisions.json', JSON.stringify(filtered, null, 2), 'application/json')}>
              <Download size={13} /> JSON
            </Button>
            <Button size="sm" variant="outline" onClick={() => download('decisions.csv', toCsv(filtered), 'text/csv')}>
              <Download size={13} /> CSV
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <select className={selectClass} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="">All types</option>
          {types.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select className={selectClass} value={urgencyFilter} onChange={(e) => setUrgencyFilter(e.target.value)}>
          <option value="">All urgencies</option>
          {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
        <select className={selectClass} value={resultFilter} onChange={(e) => setResultFilter(e.target.value)}>
          <option value="">All results</option>
          {['MET', 'AT_RISK', 'BREACHED', 'QUEUED', 'UNASSIGNED'].map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <span className="self-center text-xs text-[var(--color-text-dim)]">{filtered.length} of {decisions.length} decisions</span>
      </div>

      <div className="space-y-2">
        {filtered.length === 0 && <p className="text-sm text-[var(--color-text-dim)]">No decisions logged yet — create an emergency to see the reasoning trace.</p>}
        {filtered.map((d) => (
          <DecisionCard key={d.decision_id} decision={d} open={expanded === d.decision_id} onToggle={() => setExpanded(expanded === d.decision_id ? null : d.decision_id)} />
        ))}
      </div>
    </div>
  )
}

function DecisionCard({ decision, open, onToggle }: { decision: Decision; open: boolean; onToggle: () => void }) {
  return (
    <Card>
      <button onClick={onToggle} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
        <div className="flex min-w-0 items-center gap-3">
          <span className="font-mono text-xs text-[var(--color-text-dim)]">#{decision.decision_id}</span>
          <span className="truncate text-sm font-medium text-[var(--color-text)]">{decision.patient_name}</span>
          <Badge tone={urgencyTone(decision.urgency)}>{decision.urgency}</Badge>
          <span className="text-xs text-[var(--color-text-dim)]">{decision.emergency_type}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge tone={slaResultTone(decision.result)}>{decision.result}</Badge>
          <ChevronDown size={16} className={`text-[var(--color-text-dim)] transition-transform ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>
      {open && (
        <div className="border-t border-[var(--color-border)] px-4 py-3">
          <CostBreakdownTable trace={decision.trace} />
          <ol className="mt-3 space-y-2">
            {decision.trace.map((step, i) => (
              <TraceStepRow key={i} step={step} />
            ))}
          </ol>
        </div>
      )}
    </Card>
  )
}

/** The Hospital Feasibility Score display: selected combination's cost
 * breakdown plus the top rejected alternatives, for direct contrast. */
function CostBreakdownTable({ trace }: { trace: DecisionTraceStep[] }) {
  const considered = trace.filter((t) => t.step === 'combination_considered')
  const feasible = considered.filter((c) => c.feasible).sort((a, b) => (a.total_cost as number) - (b.total_cost as number))
  const rejected = considered.filter((c) => !c.feasible).slice(0, 2)
  const rows = [...feasible.slice(0, 3), ...rejected]
  if (rows.length === 0) return null

  return (
    <div className="mb-3 overflow-x-auto rounded-lg border border-[var(--color-border)]">
      <table className="w-full text-xs">
        <thead className="bg-[var(--color-surface-2)] text-[var(--color-text-dim)]">
          <tr>
            <th className="px-2 py-1.5 text-left">Hospital</th>
            <th className="px-2 py-1.5 text-left">Feasible</th>
            <th className="px-2 py-1.5 text-right">Travel (s)</th>
            <th className="px-2 py-1.5 text-right">Wait (s)</th>
            <th className="px-2 py-1.5 text-right">SLA penalty</th>
            <th className="px-2 py-1.5 text-right">Total cost</th>
            <th className="px-2 py-1.5 text-left">Reason</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-[var(--color-border)]/50">
              <td className="px-2 py-1.5">{String(r.hospital_name ?? r.hospital_id)}</td>
              <td className="px-2 py-1.5">{r.feasible ? '✅' : '❌'}</td>
              <td className="px-2 py-1.5 text-right">{r.feasible ? Math.round(r.travel_time_s as number) : '—'}</td>
              <td className="px-2 py-1.5 text-right">{r.feasible ? Math.round(r.waiting_time_s as number) : '—'}</td>
              <td className="px-2 py-1.5 text-right">{r.feasible ? Math.round(r.sla_risk_penalty as number) : '—'}</td>
              <td className="px-2 py-1.5 text-right font-medium">{r.feasible ? Math.round(r.total_cost as number) : '—'}</td>
              <td className="px-2 py-1.5 text-[var(--color-text-dim)]">{r.feasible ? '' : String(r.reason ?? '')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TraceStepRow({ step }: { step: DecisionTraceStep }) {
  const { step: name, ...rest } = step
  return (
    <li className="rounded-lg bg-[var(--color-surface-2)] px-3 py-2 text-xs">
      <span className="font-semibold text-[var(--color-primary)]">{name}</span>
      <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-all text-[var(--color-text-dim)]">{JSON.stringify(rest, null, 0)}</pre>
    </li>
  )
}
