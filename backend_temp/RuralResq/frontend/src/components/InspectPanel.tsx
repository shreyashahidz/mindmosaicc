import { useEffect, useState } from 'react'
import { useAppStore } from '@/store/useAppStore'
import { api } from '@/lib/api'
import { X } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'

/** Node/hospital/ambulance/road inspection side panel. Always re-fetches
 * from /api/inspect/{type}/{id} on open (never reuses cached store data),
 * so it reflects live truth even if the entity changed since last opened. */
export function InspectPanel() {
  const inspected = useAppStore((s) => s.inspected)
  const setInspected = useAppStore((s) => s.setInspected)
  const [data, setData] = useState<Record<string, unknown> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!inspected) {
      setData(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    api
      .inspect(inspected.type, inspected.id)
      .then((d) => {
        if (!cancelled) setData(d as Record<string, unknown>)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'no longer exists')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [inspected])

  if (!inspected) return null

  return (
    // Positioned to the LEFT of the always-visible 360px resource column
    // (never covers it) so hospital/ambulance list buttons stay clickable
    // while the panel is open.
    <div className="fixed right-[376px] top-0 z-40 h-full w-96 overflow-y-auto border-l border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl">
      <div className="sticky top-0 flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3">
        <h3 className="text-sm font-semibold capitalize text-[var(--color-text)]">
          {inspected.type} #{inspected.id}
        </h3>
        <button onClick={() => setInspected(null)} className="text-[var(--color-text-dim)] hover:text-[var(--color-text)]">
          <X size={16} />
        </button>
      </div>
      <div className="p-4">
        {loading && <p className="text-xs text-[var(--color-text-dim)]">Loading…</p>}
        {error && <p className="text-xs text-[var(--color-critical)]">This entity no longer exists ({error}).</p>}
        {data && !loading && <InspectContent type={inspected.type} data={data} />}
      </div>
    </div>
  )
}

function KV({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="flex items-center justify-between border-b border-[var(--color-border)]/50 py-1.5 text-xs">
      <span className="text-[var(--color-text-dim)]">{label}</span>
      <span className="text-right text-[var(--color-text)]">{String(value)}</span>
    </div>
  )
}

function InspectContent({ type, data }: { type: string; data: Record<string, unknown> }) {
  if (type === 'village') {
    const roads = (data.connected_roads as Record<string, unknown>[]) ?? []
    const emergencies = (data.emergencies_here as Record<string, unknown>[]) ?? []
    return (
      <div className="space-y-3">
        <KV label="Lat/Lon" value={`${(data.lat as number).toFixed(4)}, ${(data.lon as number).toFixed(4)}`} />
        <KV label="Connected roads" value={roads.length} />
        {roads.map((r, i) => (
          <div key={i} className="flex items-center justify-between text-xs text-[var(--color-text-dim)]">
            <span>
              {String(r.from_id)} → {String(r.to_id)}
            </span>
            {r.blocked ? <Badge tone="danger">Blocked</Badge> : <span>{(r.distance_km as number).toFixed(1)} km</span>}
          </div>
        ))}
        <KV label="Emergencies here" value={emergencies.length} />
      </div>
    )
  }

  if (type === 'hospital') {
    const specialists = (data.specialists as Record<string, number>) ?? {}
    const medicine = (data.medicine_available as Record<string, number>) ?? {}
    return (
      <div className="space-y-3">
        <KV label="Name" value={data.name} />
        <KV label="Beds" value={`${data.beds_available}/${data.beds_total}`} />
        <KV label="Current load" value={data.current_load} />
        <KV label="Est. queue delay" value={`${Math.round(data.estimated_queue_delay_s as number)}s`} />
        <p className="mt-2 text-xs font-medium text-[var(--color-text-dim)]">Specialists</p>
        <div className="flex flex-wrap gap-1">
          {Object.entries(specialists).map(([k, v]) => (
            <Badge key={k} tone={v > 0 ? 'success' : 'danger'}>
              {k}:{v}
            </Badge>
          ))}
        </div>
        <p className="mt-2 text-xs font-medium text-[var(--color-text-dim)]">Medicine (available)</p>
        <div className="flex flex-wrap gap-1">
          {Object.entries(medicine).map(([k, v]) => (
            <Badge key={k} tone={v > 0 ? 'success' : 'danger'}>
              {k}:{v}
            </Badge>
          ))}
        </div>
      </div>
    )
  }

  if (type === 'ambulance') {
    const emergency = data.assigned_emergency as Record<string, unknown> | null
    return (
      <div className="space-y-3">
        <KV label="Status" value={data.status} />
        <KV label="Node" value={data.node_id} />
        <KV label="ETA" value={`${Math.round((data.eta_s as number) ?? 0)}s`} />
        <KV label="Route length" value={(data.route as unknown[])?.length ?? 0} />
        {emergency && (
          <div className="mt-2 rounded-lg bg-[var(--color-surface-2)] p-2 text-xs">
            <p className="font-medium text-[var(--color-text)]">{String(emergency.patient_name)}</p>
            <p className="text-[var(--color-text-dim)]">{String(emergency.emergency_type)}</p>
          </div>
        )}
      </div>
    )
  }

  if (type === 'road') {
    const users = (data.ambulances_on_route as number[]) ?? []
    return (
      <div className="space-y-3">
        <KV label="From → To" value={`${data.from_id} → ${data.to_id}`} />
        <KV label="Distance" value={`${(data.distance_km as number).toFixed(2)} km`} />
        <KV label="Base speed" value={`${data.base_speed_kmh} km/h`} />
        <KV label="Road condition" value={data.road_condition} />
        <KV label="Blocked" value={data.blocked ? 'yes' : 'no'} />
        <KV label="Ambulances on this road" value={users.length} />
      </div>
    )
  }

  return null
}
