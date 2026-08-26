import { useAppStore } from '@/store/useAppStore'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Badge, slaResultTone } from '@/components/ui/Badge'
import type { DecisionTraceStep } from '@/lib/types'

/** Inline explainer shown next to the latest dispatch event so judges get
 * the headline reasoning without navigating to the full Decision Log. */
export function WhyThisHospitalCard() {
  const decision = useAppStore((s) => s.lastDispatch)
  if (!decision) return null

  const considered = decision.trace.filter((t) => t.step === 'combination_considered') as DecisionTraceStep[]
  const selected = decision.trace.find((t) => t.step === 'combination_selected')
  const dynamicReassignment = Boolean(selected?.dynamic_resource_reassignment)

  // Group by hospital, keep the best (lowest ambulance-specific) entry per hospital for a compact readout.
  const byHospital = new Map<number, DecisionTraceStep>()
  for (const c of considered) {
    const hid = c.hospital_id as number | undefined
    if (hid === undefined) continue
    const existing = byHospital.get(hid)
    if (!existing) {
      byHospital.set(hid, c)
    } else if (c.feasible && (!existing.feasible || (c.total_cost as number) < (existing.total_cost as number))) {
      byHospital.set(hid, c)
    }
  }

  return (
    <Card>
      <CardHeader
        title={`Why this hospital? — ${decision.patient_name}`}
        right={<Badge tone={slaResultTone(decision.result)}>{decision.result}</Badge>}
        subtitle={dynamicReassignment ? 'dynamic resource reassignment (returning ambulances only)' : undefined}
      />
      <CardBody className="space-y-1.5">
        {[...byHospital.values()].map((c, i) => (
          <div key={i} className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--color-text)]">
              {c.feasible ? '✅' : '❌'} {String(c.hospital_name ?? `Hospital ${c.hospital_id}`)}
              {c.hospital_id === selected?.hospital_id && <span className="ml-1 font-semibold text-[var(--color-primary)]">(selected)</span>}
            </span>
            <span className="text-[var(--color-text-dim)]">
              {c.feasible
                ? `total cost ${((c.total_cost as number) / 60).toFixed(1)} min`
                : String(c.reason ?? 'not feasible')}
            </span>
          </div>
        ))}
        {byHospital.size === 0 && <p className="text-xs text-[var(--color-text-dim)]">No candidate hospitals were evaluated.</p>}
      </CardBody>
    </Card>
  )
}
