import { useEffect, useState } from 'react'
import { useAppStore } from '@/store/useAppStore'
import { api } from '@/lib/api'
import { PageHeader } from '@/components/PageHeader'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'

const FIELDS: { key: string; label: string; min: number; max: number; step: number }[] = [
  { key: 'num_villages', label: 'Villages (graph nodes)', min: 50, max: 5000, step: 10 },
  { key: 'num_hospitals', label: 'Hospitals', min: 2, max: 100, step: 1 },
  { key: 'num_ambulances', label: 'Ambulances', min: 2, max: 200, step: 1 },
  { key: 'k', label: 'Road edges per node (k-NN)', min: 2, max: 10, step: 1 },
  { key: 'concurrent_emergency_request_count', label: 'Concurrent emergency request count', min: 1, max: 50, step: 1 },
  { key: 'road_closure_frequency', label: 'Road closure frequency (0-1 per tick)', min: 0, max: 1, step: 0.05 },
  { key: 'beds_min', label: 'Hospital beds — min', min: 1, max: 100, step: 1 },
  { key: 'beds_max', label: 'Hospital beds — max', min: 1, max: 200, step: 1 },
  { key: 'simulation_speed', label: 'Simulation speed multiplier', min: 0.25, max: 5, step: 0.25 },
]

export default function SettingsPage() {
  const config = useAppStore((s) => s.config)
  const regenerating = useAppStore((s) => s.regenerating)
  const setRegenerating = useAppStore((s) => s.setRegenerating)
  const [form, setForm] = useState<Record<string, number>>({})
  const [lastConfirmed, setLastConfirmed] = useState<Record<string, unknown> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (config) {
      setForm({
        num_villages: config.num_villages,
        num_hospitals: config.num_hospitals,
        num_ambulances: config.num_ambulances,
        k: config.k,
        concurrent_emergency_request_count: config.concurrent_emergency_request_count,
        road_closure_frequency: config.road_closure_frequency,
        beds_min: config.beds_min,
        beds_max: config.beds_max,
        simulation_speed: config.simulation_speed,
      })
    }
  }, [config])

  async function apply() {
    setRegenerating(true)
    setError(null)
    try {
      const result = await api.updateConfig(form)
      setLastConfirmed(result as Record<string, unknown>)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'failed to update configuration')
      setRegenerating(false)
    }
    // regenerating is cleared by the WS 'state_regenerated' handler
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)] p-4">
      <PageHeader title="Settings — Dynamic Configuration" />
      <div className="mx-auto max-w-2xl space-y-4">
        <Card>
          <CardHeader
            title="Simulation configuration"
            subtitle="Every field here calls POST /api/config/update and fully regenerates backend state — never just a local display change."
          />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <label key={f.key} className="text-xs text-[var(--color-text-dim)]">
                {f.label}: <span className="font-semibold text-[var(--color-text)]">{form[f.key]}</span>
                <input
                  type="range"
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  value={form[f.key] ?? f.min}
                  onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: Number(e.target.value) }))}
                  className="mt-1 w-full accent-[var(--color-primary)]"
                  disabled={regenerating}
                />
              </label>
            ))}
          </CardBody>
        </Card>

        {error && <p className="text-xs text-[var(--color-critical)]">{error}</p>}

        <Button disabled={regenerating} onClick={apply}>
          {regenerating ? 'Regenerating simulation…' : 'Apply Configuration'}
        </Button>

        {lastConfirmed && (
          <Card>
            <CardHeader title="Backend confirmed" subtitle="Actual counts returned by the server after regeneration" />
            <CardBody>
              <pre className="overflow-x-auto text-xs text-[var(--color-text-dim)]">{JSON.stringify(lastConfirmed, null, 2)}</pre>
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  )
}
