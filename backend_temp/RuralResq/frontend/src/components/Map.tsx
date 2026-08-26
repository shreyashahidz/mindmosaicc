import { useEffect, useRef } from 'react'
import { useAppStore } from '@/store/useAppStore'
import type { Ambulance, GraphNode } from '@/lib/types'

const STATUS_COLOR: Record<string, string> = {
  AVAILABLE: '#22c55e',
  EN_ROUTE: '#3b82f6',
  BUSY: '#f97316',
  RETURNING: '#a855f7',
  MAINTENANCE: '#6b7280',
}

interface Viewport {
  scale: number
  offsetX: number
  offsetY: number
}

interface Projected {
  minLat: number
  maxLat: number
  minLon: number
  maxLon: number
}

function fitBounds(nodes: GraphNode[]): Projected {
  if (nodes.length === 0) return { minLat: 0, maxLat: 1, minLon: 0, maxLon: 1 }
  let minLat = Infinity,
    maxLat = -Infinity,
    minLon = Infinity,
    maxLon = -Infinity
  for (const n of nodes) {
    if (n.lat < minLat) minLat = n.lat
    if (n.lat > maxLat) maxLat = n.lat
    if (n.lon < minLon) minLon = n.lon
    if (n.lon > maxLon) maxLon = n.lon
  }
  return { minLat, maxLat, minLon, maxLon }
}

export function MapView({ onSelect }: { onSelect: (type: 'village' | 'hospital' | 'ambulance' | 'road', id: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<Viewport>({ scale: 1, offsetX: 0, offsetY: 0 })
  const dragRef = useRef<{ dragging: boolean; lastX: number; lastY: number; moved: boolean }>({
    dragging: false,
    lastX: 0,
    lastY: 0,
    moved: false,
  })
  const rafRef = useRef<number | null>(null);
  const nodeByIdRef = useRef<Map<number, GraphNode>>(new Map())
  const fittedRef = useRef(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    function resize() {
      if (!canvas || !container) return
      const rect = container.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      canvas.width = rect.width * dpr
      canvas.height = rect.height * dpr
      canvas.style.width = `${rect.width}px`
      canvas.style.height = `${rect.height}px`
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(container)

    function worldToScreen(lat: number, lon: number, bounds: Projected, w: number, h: number) {
      const vp = viewportRef.current
      const spanLat = Math.max(bounds.maxLat - bounds.minLat, 1e-6)
      const spanLon = Math.max(bounds.maxLon - bounds.minLon, 1e-6)
      const pad = 40
      const sx = (w - pad * 2) / spanLon
      const sy = (h - pad * 2) / spanLat
      const s = Math.min(sx, sy)
      const baseX = pad + (lon - bounds.minLon) * s
      const baseY = h - pad - (lat - bounds.minLat) * s // invert Y so north is up
      return { x: baseX * vp.scale + vp.offsetX, y: baseY * vp.scale + vp.offsetY }
    }

    function draw() {
      if (!canvas || !container) return
      const rect = container.getBoundingClientRect()
      const w = rect.width
      const h = rect.height
      const state = useAppStore.getState()
      const { nodes, edges, hospitals, ambulances, ambulanceUpdatedAt } = state
      const bounds = fitBounds(nodes)
      nodeByIdRef.current = new Map(nodes.map((n) => [n.id, n]))

      ctx!.clearRect(0, 0, w, h)
      ctx!.fillStyle = '#0b1220'
      ctx!.fillRect(0, 0, w, h)

      // viewport culling bounds in screen space (just the canvas itself, with margin)
      const cullMargin = 60

      // --- edges ---
      for (const e of edges) {
        const a = nodeByIdRef.current.get(e.from_id)
        const b = nodeByIdRef.current.get(e.to_id)
        if (!a || !b) continue
        const p1 = worldToScreen(a.lat, a.lon, bounds, w, h)
        const p2 = worldToScreen(b.lat, b.lon, bounds, w, h)
        if (
          (p1.x < -cullMargin && p2.x < -cullMargin) ||
          (p1.x > w + cullMargin && p2.x > w + cullMargin) ||
          (p1.y < -cullMargin && p2.y < -cullMargin) ||
          (p1.y > h + cullMargin && p2.y > h + cullMargin)
        ) {
          continue
        }
        ctx!.beginPath()
        ctx!.moveTo(p1.x, p1.y)
        ctx!.lineTo(p2.x, p2.y)
        if (e.blocked) {
          ctx!.strokeStyle = '#ef4444'
          ctx!.setLineDash([5, 4])
          ctx!.lineWidth = 2
        } else {
          ctx!.strokeStyle = '#24314f'
          ctx!.setLineDash([])
          ctx!.lineWidth = 1
        }
        ctx!.stroke()
      }
      ctx!.setLineDash([])

      // --- villages ---
      for (const n of nodes) {
        if (n.kind !== 'village') continue
        const p = worldToScreen(n.lat, n.lon, bounds, w, h)
        if (p.x < -cullMargin || p.x > w + cullMargin || p.y < -cullMargin || p.y > h + cullMargin) continue
        ctx!.beginPath()
        ctx!.arc(p.x, p.y, 2.2 * Math.min(viewportRef.current.scale, 2), 0, Math.PI * 2)
        ctx!.fillStyle = '#3a4a6b'
        ctx!.fill()
      }

      // --- hospitals ---
      for (const hosp of Object.values(hospitals)) {
        const n = nodeByIdRef.current.get(hosp.node_id)
        if (!n) continue
        const p = worldToScreen(n.lat, n.lon, bounds, w, h)
        const ratio = hosp.beds_total ? hosp.beds_available / hosp.beds_total : 0
        const color = ratio <= 0 ? '#ef4444' : ratio < 0.25 ? '#f97316' : '#22c55e'
        const r = 6 * Math.min(viewportRef.current.scale, 2)
        ctx!.beginPath()
        ctx!.rect(p.x - r, p.y - r, r * 2, r * 2)
        ctx!.fillStyle = color
        ctx!.fill()
        ctx!.strokeStyle = '#0b1220'
        ctx!.lineWidth = 1.5
        ctx!.stroke()
      }

      // --- ambulances (interpolated) ---
      const now = Date.now()
      for (const amb of Object.values(ambulances)) {
        const pos = interpolateAmbulancePosition(amb, nodeByIdRef.current, ambulanceUpdatedAt[amb.id] ?? now, now)
        if (!pos) continue
        const p = worldToScreen(pos.lat, pos.lon, bounds, w, h)
        if (p.x < -cullMargin || p.x > w + cullMargin || p.y < -cullMargin || p.y > h + cullMargin) continue
        const r = 4.5 * Math.min(viewportRef.current.scale, 2)
        ctx!.beginPath()
        ctx!.arc(p.x, p.y, r, 0, Math.PI * 2)
        ctx!.fillStyle = STATUS_COLOR[amb.status] ?? '#e6ecfb'
        ctx!.fill()
        ctx!.strokeStyle = '#0b1220'
        ctx!.lineWidth = 1
        ctx!.stroke()
      }

      rafRef.current = requestAnimationFrame(draw)
    }

    function screenToWorld(px: number, py: number): { lat: number; lon: number } | null {
      const rect = container!.getBoundingClientRect()
      const w = rect.width
      const h = rect.height
      const state = useAppStore.getState()
      const bounds = fitBounds(state.nodes)
      const vp = viewportRef.current
      const spanLat = Math.max(bounds.maxLat - bounds.minLat, 1e-6)
      const spanLon = Math.max(bounds.maxLon - bounds.minLon, 1e-6)
      const pad = 40
      const s = Math.min((w - pad * 2) / spanLon, (h - pad * 2) / spanLat)
      const baseX = (px - vp.offsetX) / vp.scale
      const baseY = (py - vp.offsetY) / vp.scale
      const lon = bounds.minLon + (baseX - pad) / s
      const lat = bounds.minLat + (h - pad - baseY) / s
      return { lat, lon }
    }

    function handlePointerDown(e: PointerEvent) {
      dragRef.current = { dragging: true, lastX: e.clientX, lastY: e.clientY, moved: false }
    }
    function handlePointerMove(e: PointerEvent) {
      const d = dragRef.current
      if (!d.dragging) return
      const dx = e.clientX - d.lastX
      const dy = e.clientY - d.lastY
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) d.moved = true
      viewportRef.current.offsetX += dx
      viewportRef.current.offsetY += dy
      d.lastX = e.clientX
      d.lastY = e.clientY
    }
    function handlePointerUp(e: PointerEvent) {
      const d = dragRef.current
      dragRef.current.dragging = false
      if (d.moved) return // was a pan, not a click

      const rect = canvas!.getBoundingClientRect()
      const px = e.clientX - rect.left
      const py = e.clientY - rect.top
      const world = screenToWorld(px, py)
      if (!world) return

      const state = useAppStore.getState()
      // hit-test ambulances first (smallest, most specific), then hospitals, then villages, then roads
      let best: { type: 'village' | 'hospital' | 'ambulance' | 'road'; id: string; dist: number } | null = null
      const bounds = fitBounds(state.nodes)
      const rect2 = container!.getBoundingClientRect()

      function screenPointFor(lat: number, lon: number) {
        return worldToScreen(lat, lon, bounds, rect2.width, rect2.height)
      }

      for (const amb of Object.values(state.ambulances)) {
        const pos = interpolateAmbulancePosition(amb, nodeByIdRef.current, state.ambulanceUpdatedAt[amb.id] ?? Date.now(), Date.now())
        if (!pos) continue
        const p = screenPointFor(pos.lat, pos.lon)
        const d2 = Math.hypot(p.x - px, p.y - py)
        if (d2 < 12 && (!best || d2 < best.dist)) best = { type: 'ambulance', id: String(amb.id), dist: d2 }
      }
      for (const h of Object.values(state.hospitals)) {
        const n = nodeByIdRef.current.get(h.node_id)
        if (!n) continue
        const p = screenPointFor(n.lat, n.lon)
        const d2 = Math.hypot(p.x - px, p.y - py)
        if (d2 < 14 && (!best || d2 < best.dist)) best = { type: 'hospital', id: String(h.id), dist: d2 }
      }
      if (!best) {
        for (const n of state.nodes) {
          if (n.kind !== 'village') continue
          const p = screenPointFor(n.lat, n.lon)
          const d2 = Math.hypot(p.x - px, p.y - py)
          if (d2 < 10 && (!best || d2 < best.dist)) best = { type: 'village', id: String(n.id), dist: d2 }
        }
      }
      if (!best) {
        for (const edge of state.edges) {
          const a = nodeByIdRef.current.get(edge.from_id)
          const b = nodeByIdRef.current.get(edge.to_id)
          if (!a || !b) continue
          const p1 = screenPointFor(a.lat, a.lon)
          const p2 = screenPointFor(b.lat, b.lon)
          const d2 = distToSegment(px, py, p1.x, p1.y, p2.x, p2.y)
          if (d2 < 6 && (!best || d2 < best.dist)) best = { type: 'road', id: `${edge.from_id}-${edge.to_id}`, dist: d2 }
        }
      }
      if (best) onSelect(best.type, best.id)
    }
    function handleWheel(e: WheelEvent) {
      e.preventDefault()
      const rect = canvas!.getBoundingClientRect()
      const px = e.clientX - rect.left
      const py = e.clientY - rect.top
      const vp = viewportRef.current
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1
      const newScale = Math.min(8, Math.max(0.5, vp.scale * factor))
      // zoom toward cursor
      vp.offsetX = px - ((px - vp.offsetX) / vp.scale) * newScale
      vp.offsetY = py - ((py - vp.offsetY) / vp.scale) * newScale
      vp.scale = newScale
    }

    canvas.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    canvas.addEventListener('wheel', handleWheel, { passive: false })

    rafRef.current = requestAnimationFrame(draw)

    return () => {
      ro.disconnect()
      canvas.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      canvas.removeEventListener('wheel', handleWheel)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [onSelect])

  // fit-to-view once nodes first load
  useEffect(() => {
    const unsub = useAppStore.subscribe((s) => {
      if (!fittedRef.current && s.nodes.length > 0) {
        fittedRef.current = true
        viewportRef.current = { scale: 1, offsetX: 0, offsetY: 0 }
      }
    })
    return unsub
  }, [])

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden rounded-xl border border-[var(--color-border)] bg-[#0b1220]">
      <canvas ref={canvasRef} className="h-full w-full cursor-grab active:cursor-grabbing touch-none" />
      <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-2 rounded-lg bg-black/40 px-2 py-1 text-[10px] text-[var(--color-text-dim)] backdrop-blur">
        <LegendDot color="#22c55e" label="Available" />
        <LegendDot color="#3b82f6" label="En route" />
        <LegendDot color="#f97316" label="Busy" />
        <LegendDot color="#a855f7" label="Returning" />
        <LegendDot color="#6b7280" label="Maintenance" />
      </div>
    </div>
  )
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />
      {label}
    </span>
  )
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq
  t = Math.max(0, Math.min(1, t))
  const projX = x1 + t * dx
  const projY = y1 + t * dy
  return Math.hypot(px - projX, py - projY)
}

/** Interpolates an ambulance's lat/lon along its route, extrapolating
 * slightly past the last known route_progress using wall-clock time so
 * motion looks continuous between ~1.5s backend movement ticks. */
function interpolateAmbulancePosition(
  amb: Ambulance,
  nodeById: Map<number, GraphNode>,
  lastUpdateMs: number,
  nowMs: number
): { lat: number; lon: number } | null {
  if (!amb.route || amb.route.length === 0) {
    const n = nodeById.get(amb.node_id)
    return n ? { lat: n.lat, lon: n.lon } : null
  }
  if (amb.route.length === 1) {
    const n = nodeById.get(amb.route[0])
    return n ? { lat: n.lat, lon: n.lon } : null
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
  return { lat: a.lat + (b.lat - a.lat) * localT, lon: a.lon + (b.lon - a.lon) * localT }
}
