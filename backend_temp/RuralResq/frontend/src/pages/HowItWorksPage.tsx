import { PageHeader } from '@/components/PageHeader'
import { Card, CardBody } from '@/components/ui/Card'

const STAGES = [
  { title: 'Priority Queue', detail: 'heapq entry-finder pattern, O(log n) push/update/pop. Key: (severity, -wait, sla_deadline, id).' },
  { title: 'Feasibility Filter', detail: 'Rejects hospitals lacking the required specialist, beds, or medicine — each with a specific reason string.' },
  { title: 'Candidate Generation', detail: 'A bounded shortlist of the closest AVAILABLE/RETURNING ambulances, crossed with every feasible hospital.' },
  { title: 'Cost Evaluation', detail: 'travel_time (A*) + waiting_time (simulated) + sla_risk_penalty, weighted by named constants w1/w2/w3.' },
  { title: 'Resource Lock', detail: 'asyncio.Lock guards the whole reservation so two emergencies can never double-book the same bed/ambulance/medicine unit.' },
  { title: 'Dispatch', detail: 'Route built with A*, ambulance marked EN_ROUTE, bed + medicine reserved, decision trace appended.' },
]

export default function HowItWorksPage() {
  return (
    <div className="min-h-screen bg-[var(--color-bg)] p-4">
      <PageHeader title="How It Works" />
      <div className="mx-auto max-w-3xl space-y-6">
        <Card>
          <CardBody>
            <p className="text-sm text-[var(--color-text-dim)]">
              Every dispatch decision runs through the same six-stage pipeline. Ambulance and hospital selection are
              evaluated <strong className="text-[var(--color-text)]">jointly</strong> — because the choice of
              ambulance changes which hospital is optimal, the system never picks the nearest ambulance and then
              finds its hospital afterward.
            </p>
          </CardBody>
        </Card>

        <div className="space-y-2">
          {STAGES.map((s, i) => (
            <div key={s.title} className="flex items-start gap-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--color-primary)] text-sm font-bold text-[var(--color-primary)]">
                {i + 1}
              </div>
              <Card className="flex-1">
                <CardBody>
                  <p className="text-sm font-semibold text-[var(--color-text)]">{s.title}</p>
                  <p className="mt-1 text-xs text-[var(--color-text-dim)]">{s.detail}</p>
                </CardBody>
              </Card>
              {i < STAGES.length - 1 && <span className="sr-only">then</span>}
            </div>
          ))}
        </div>

        <Card>
          <CardBody>
            <p className="text-sm font-semibold text-[var(--color-text)]">Why not just shortest path?</p>
            <p className="mt-1 text-xs text-[var(--color-text-dim)]">
              The nearest hospital might lack the required specialist, have zero beds, or be out of the needed
              medicine. RuralResQ filters for feasibility first, then picks the minimum-cost feasible option — the
              fastest FEASIBLE response, not the shortest route.
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
