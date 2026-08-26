import { useAppStore } from '@/store/useAppStore'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { bedsRatio, hospitalIsFull, lowStockMedicines } from '@/lib/thresholds'

export function HospitalPanel({ onSelect }: { onSelect: (id: number) => void }) {
  const hospitals = Object.values(useAppStore((s) => s.hospitals)).sort((a, b) => a.id - b.id)

  return (
    <Card>
      <CardHeader title="Hospitals" subtitle={`${hospitals.length} in network`} />
      <CardBody className="max-h-72 space-y-2 overflow-y-auto">
        {hospitals.map((h) => {
          const ratio = bedsRatio(h)
          const full = hospitalIsFull(h)
          const lowStock = lowStockMedicines(h)
          return (
            <button
              key={h.id}
              onClick={() => onSelect(h.id)}
              className="w-full rounded-lg bg-[var(--color-surface-2)] px-3 py-2 text-left hover:brightness-125"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--color-text)]">{h.name}</span>
                {full && <Badge tone="danger">Full</Badge>}
                {!full && lowStock.length > 0 && <Badge tone="warning">Low stock</Badge>}
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/30">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.round(ratio * 100)}%`,
                    background: ratio <= 0 ? '#ef4444' : ratio < 0.25 ? '#f97316' : '#22c55e',
                  }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--color-text-dim)]">
                <span>
                  {h.beds_available}/{h.beds_total} beds
                </span>
                <span>load {h.current_load}</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {Object.entries(h.specialists).map(([spec, count]) => (
                  <span
                    key={spec}
                    className={`rounded px-1.5 py-0.5 text-[10px] ${count > 0 ? 'bg-[var(--color-low)]/15 text-[var(--color-low)]' : 'bg-[var(--color-critical)]/15 text-[var(--color-critical)]'}`}
                  >
                    {spec}:{count}
                  </span>
                ))}
              </div>
            </button>
          )
        })}
      </CardBody>
    </Card>
  )
}
