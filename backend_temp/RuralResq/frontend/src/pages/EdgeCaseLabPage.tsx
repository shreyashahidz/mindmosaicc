import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import { useAppStore } from '@/store/useAppStore'
import { PageHeader } from '@/components/PageHeader'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Badge, slaResultTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'

interface ScenarioDef {
  name: string
  title: string
  description: string
}

const SCENARIOS: ScenarioDef[] = [
  {
    name: 'no_direct_route',
    title: '1. No Direct Road Route',
    description: 'Disconnects a village down to one long detour edge, then dispatches an emergency from it — the route must go the long way around.',
  },
  {
    name: 'specialist_unavailable',
    title: '2. Required Specialist Unavailable',
    description: 'Zeroes a specialty at the two nearest hospitals, then creates an emergency needing it — the nearest two get rejected with exact reasons, a further hospital is selected instead.',
  },
  {
    name: 'all_ambulances_occupied',
    title: '3. All Ambulances Occupied',
    description: 'Takes every ambulance offline, fires a CRITICAL emergency — it must queue, not crash, then auto-dispatch the instant one ambulance is released (~8s later).',
  },
  {
    name: 'resources_depleted',
    title: '4. Hospital Bed/Medicine Depleted',
    description: 'Zeroes beds and a medicine at every hospital, creates an emergency needing it — every hospital is rejected with exact reasons, then auto-resolves once a resource frees up (~8s later).',
  },
  {
    name: 'simultaneous_critical',
    title: '5. Simultaneous High-Priority Emergencies',
    description: 'Fires 5 CRITICAL emergencies in the same tick — the concurrency-guarded dispatcher must resolve all of them with zero double-assignment.',
  },
  {
    name: 'dynamic_road_closure',
    title: '6. Dynamic Road Closure',
    description: 'Blocks a road edge directly under an ambulance already en route — shows the before/after route and ETA delay.',
  },
]

export default function EdgeCaseLabPage() {
  const decisions = useAppStore((s) => s.decisions)
  const [results, setResults] = useState<Record<string, Record<string, unknown>>>({})
  const [running, setRunning] = useState<string | null>(null)

  async function run(name: string) {
    setRunning(name)
    try {
      const result = await api.runScenario(name)
      setResults((r) => ({ ...r, [name]: result as Record<string, unknown> }))
    } catch (err) {
      setResults((r) => ({ ...r, [name]: { success: false, reason: err instanceof Error ? err.message : 'failed' } }))
    } finally {
      setRunning(null)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)] p-4">
      <PageHeader title="Edge Case Lab" />
      <p className="mb-4 max-w-3xl text-sm text-[var(--color-text-dim)]">
        Each scenario is a thin wrapper around the real dispatch/rerouting engine with pre-set state — no separate
        logic path. Run one, then check the resulting Decision Log entry for the full reasoning trace.
      </p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {SCENARIOS.map((s) => (
          <Card key={s.name}>
            <CardHeader title={s.title} right={<Button size="sm" disabled={running !== null} onClick={() => run(s.name)}>{running === s.name ? 'Running…' : 'Run'}</Button>} />
            <CardBody>
              <p className="text-xs text-[var(--color-text-dim)]">{s.description}</p>
              {results[s.name] && <ResultPanel result={results[s.name]} decisions={decisions} />}
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  )
}

function ResultPanel({ result, decisions }: { result: Record<string, unknown>; decisions: ReturnType<typeof useAppStore.getState>['decisions'] }) {
  const emergencyIds: number[] = Array.isArray(result.emergency_ids)
    ? (result.emergency_ids as number[])
    : typeof result.emergency_id === 'number'
      ? [result.emergency_id as number]
      : []
  const relatedDecisions = decisions.filter((d) => emergencyIds.includes(d.emergency_id))

  return (
    <div className="mt-3 space-y-2 border-t border-[var(--color-border)] pt-2">
      {result.success === false && <p className="text-xs text-[var(--color-critical)]">{String(result.reason ?? 'failed')}</p>}
      <pre className="max-h-40 overflow-auto rounded-lg bg-[var(--color-surface-2)] p-2 text-[10px] text-[var(--color-text-dim)]">
        {JSON.stringify(result, null, 1)}
      </pre>
      {relatedDecisions.length > 0 && (
        <div className="space-y-1">
          {relatedDecisions.map((d) => (
            <div key={d.decision_id} className="flex items-center justify-between rounded-md bg-[var(--color-surface-2)] px-2 py-1 text-xs">
              <span className="text-[var(--color-text)]">{d.patient_name}</span>
              <div className="flex items-center gap-2">
                <Badge tone={slaResultTone(d.result)}>{d.result}</Badge>
                <Link to="/decisions" className="text-[var(--color-primary)] hover:underline">
                  View in Decision Log →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
