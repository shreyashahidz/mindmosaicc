import { useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, TileLayer, Polyline, CircleMarker, Rectangle, useMap } from 'react-leaflet'
import type { LatLngExpression } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useAppStore } from '@/store/useAppStore'
import type { Ambulance, GraphNode } from '@/lib/types'

const STATUS_COLOR: Record<string, string> = {
  AVAILABLE: '#0d9488',
  EN_ROUTE: '#2563eb',
  BUSY: '#ea580c',
  RETURNING: '#a855f7',
  MAINTENANCE: '#64748b',
}

/** Interpolates an ambulance's lat/lon along its route, extrapolating past
 * the last known route_progress using wall-clock time so motion looks
 * continuous between backend movement ticks, and actually follows the real
 * road geometry when the graph is OSM-derived. */
function interpolateAmbulancePosition(
  amb: Ambulance,
  nodeById: Map<number, GraphNode>,
  lastUpdateMs: number,
  nowMs: number
): [number, number] | null {
  if (!amb.route || amb.route.length === 0) {
    const n = nodeById.get(amb.node_id)
    return n ? [n.lat, n.lon] : null
  }
  if (amb.route.length === 1) {
    const n = nodeById.get(amb.route[0])
    return n ? [n.lat, n.lon] : null
  }
  const total = amb.eta_s || 1
  const extrapolatedElapsedS = (nowMs - lastUpdateMs) / 1000
  const progress = Math.min(1, amb.route_progress + extrapolatedElapsedS / Math.max(total, 1))
  const segCount = amb.route.length - 1
  const target = progress * segCount
  const idx = Math.min(segCount - 1, Math.floor(target))
  const localT = target - idx
  const a = nodeById.get(amb.route[idx])
  const b = nodeById.get(amb.route[idx + 1])
  if (!a || !b) return null
  return [a.lat + (b.lat - a.lat) * localT, a.lon + (b.lon - a.lon) * localT]
}

function FitToNodes({ nodes }: { nodes: GraphNode[] }) {
  const map = useMap()
  const fitted = useRef(false)
  useEffect(() => {
    if (fitted.current || nodes.length === 0) return
    fitted.current = true
    const lats = nodes.map((n) => n.lat)
    const lons = nodes.map((n) => n.lon)
    map.fitBounds([
      [Math.min(...lats), Math.min(...lons)],
      [Math.max(...lats), Math.max(...lons)],
    ])
  }, [nodes, map])
  return null
}

export function LeafletMap({ onSelect }: { onSelect: (type: 'village' | 'hospital' | 'ambulance' | 'road', id: string) => void }) {
  const nodes = useAppStore((s) => s.nodes)
  const edges = useAppStore((s) => s.edges)
  const hospitals = useAppStore((s) => s.hospitals)
  const ambulances = useAppStore((s) => s.ambulances)
  const ambulanceUpdatedAt = useAppStore((s) => s.ambulanceUpdatedAt)

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])
  const center: LatLngExpression = nodes.length
    ? [nodes[0].lat, nodes[0].lon]
    : [20.10, 78.10]

  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 300)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl glass-card">
      <MapContainer center={center} zoom={13} className="h-full w-full" style={{ background: '#dfe9e6' }} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitToNodes nodes={nodes} />

        {edges.map((e, i) => {
          const a = nodeById.get(e.from_id)
          const b = nodeById.get(e.to_id)
          if (!a || !b) return null
          return (
            <Polyline
              key={`${e.from_id}-${e.to_id}-${i}`}
              positions={[
                [a.lat, a.lon],
                [b.lat, b.lon],
              ]}
              pathOptions={{
                color: e.blocked ? '#e11d48' : '#0f766e',
                weight: e.blocked ? 3 : 1.5,
                opacity: e.blocked ? 0.9 : 0.35,
                dashArray: e.blocked ? '6 6' : undefined,
              }}
              eventHandlers={{ click: () => onSelect('road', `${e.from_id}-${e.to_id}`) }}
            />
          )
        })}

        {Object.values(hospitals).map((h) => {
          const n = nodeById.get(h.node_id)
          if (!n) return null
          const ratio = h.beds_total ? h.beds_available / h.beds_total : 0
          const color = ratio <= 0 ? '#e11d48' : ratio < 0.25 ? '#ea580c' : '#0f766e'
          return (
            <CircleMarker
              key={`h-${h.id}`}
              center={[n.lat, n.lon]}
              radius={8}
              pathOptions={{ color: '#0f2a26', weight: 1.5, fillColor: color, fillOpacity: 0.95 }}
              eventHandlers={{ click: () => onSelect('hospital', String(h.id)) }}
            />
          )
        })}

        {Object.values(ambulances).map((amb) => {
          const pos = interpolateAmbulancePosition(amb, nodeById, ambulanceUpdatedAt[amb.id] ?? Date.now(), Date.now())
          if (!pos) return null
          void tick // force re-render each tick for smooth motion
          return (
            <CircleMarker
              key={`a-${amb.id}`}
              center={pos}
              radius={6}
              pathOptions={{ color: '#ffffff', weight: 2, fillColor: STATUS_COLOR[amb.status] ?? '#334155', fillOpacity: 1 }}
              eventHandlers={{ click: () => onSelect('ambulance', String(amb.id)) }}
            />
          )
        })}
      </MapContainer>
    </div>
  )
}
