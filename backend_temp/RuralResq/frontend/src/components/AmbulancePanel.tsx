import { useAppStore } from '@/store/useAppStore'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'

const STATUS_DOT: Record<string, string> = {
  AVAILABLE: 'bg-[var(--color-available)]',
  EN_ROUTE: 'bg-[var(--color-en-route)]',
  BUSY: 'bg-[var(--color-busy)]',
  RETURNING: 'bg-[var(--color-returning)]',
  MAINTENANCE: 'bg-[var(--color-maintenance)]',
}

export function AmbulancePanel({ onSelect }: { onSelect: (id: number) => void }) {
  const ambulances = Object.values(useAppStore((s) => s.ambulances)).sort((a, b) => a.id - b.id)
  const counts = ambulances.reduce<Record<string, number>>((acc, a) => {
    acc[a.status] = (acc[a.status] ?? 0) + 1
    return acc
  }, {})

  return (
    <Card>
      <CardHeader
        title="Ambulances"
        subtitle={Object.entries(counts)
          .map(([k, v]) => `${v} ${k.toLowerCase()}`)
          .join(' · ')}
      />
      <CardBody className="max-h-72 space-y-1.5 overflow-y-auto">
        {ambulances.map((a) => (
          <button
            key={a.id}
            onClick={() => onSelect(a.id)}
            className="flex w-full items-center justify-between rounded-lg bg-[var(--color-surface-2)] px-3 py-2 text-left hover:brightness-125"
          >
            <div className="flex items-center gap-2">
              <span className={`inline-block h-2.5 w-2.5 rounded-full ${STATUS_DOT[a.status] ?? 'bg-gray-400'}`} />
              <span className="text-sm text-[var(--color-text)]">Ambulance #{a.id}</span>
            </div>
            <span className="text-[11px] text-[var(--color-text-dim)]">
              {a.status}
              {a.status !== 'AVAILABLE' && a.eta_s > 0 ? ` · ETA ${Math.round((1 - a.route_progress) * a.eta_s)}s` : ''}
            </span>
          </button>
        ))}
      </CardBody>
    </Card>
  )
}
