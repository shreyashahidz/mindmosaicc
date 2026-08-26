import { useEffect, useRef } from 'react'
import { API_BASE, WS_URL } from '@/lib/utils'
import { hospitalIsFull, lowStockMedicines } from '@/lib/thresholds'
import { useAppStore } from './useAppStore'
import type {
  Ambulance,
  Decision,
  Emergency,
  GraphEdge,
  GraphNode,
  Hospital,
  SimulationConfig,
  Stats,
  UrgencyLevel,
} from '@/lib/types'

const RECONNECT_DELAY_MS = 1500

async function fetchJson<T>(path: string): Promise<T> {
  const r = await fetch(`${API_BASE}${path}`)
  if (!r.ok) throw new Error(`${path} -> ${r.status}`)
  return r.json() as Promise<T>
}

/** Full wholesale refresh -- used on first load and after state_regenerated. */
async function loadAllFromBackend() {
  const store = useAppStore.getState()
  try {
    const [graph, hospitals, ambulances, emergencies, decisions, stats, config] = await Promise.all([
      fetchJson<{ nodes: GraphNode[]; edges: GraphEdge[] }>('/api/graph'),
      fetchJson<Hospital[]>('/api/hospitals'),
      fetchJson<Ambulance[]>('/api/ambulances'),
      fetchJson<Emergency[]>('/api/emergencies'),
      fetchJson<Decision[]>('/api/decisions'),
      fetchJson<Stats>('/api/stats'),
      fetchJson<SimulationConfig>('/api/config'),
    ])
    store.setBackendConnected(true)
    store.setGraph(graph.nodes, graph.edges)
    store.setHospitals(hospitals)
    store.setAmbulances(ambulances)
    store.setEmergencies(emergencies)
    store.setDecisions(decisions)
    store.setStats(stats)
    store.setConfig(config)
  } catch {
    store.setBackendConnected(false)
  }
}

const URGENCY_LABEL: Record<UrgencyLevel, string> = {
  CRITICAL: 'CRITICAL',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
}

function handleMessage(raw: string) {
  const store = useAppStore.getState()
  let msg: { type: string; data: unknown }
  try {
    msg = JSON.parse(raw)
  } catch {
    return
  }
  const { type, data } = msg

  switch (type) {
    case 'state_regenerated': {
      store.setRegenerating(false)
      store.pushNotification({
        type: 'info',
        title: 'Simulation regenerated',
        message: 'Backend applied the new configuration -- refreshing everything.',
      })
      void loadAllFromBackend()
      break
    }
    case 'emergency_created': {
      const e = data as Emergency
      store.upsertEmergency(e)
      if (e.urgency === 'CRITICAL') {
        store.pushNotification({
          type: 'critical',
          title: 'New CRITICAL emergency',
          message: `${e.patient_name} (${e.emergency_type}) at village ${e.node_id}`,
        })
      }
      break
    }
    case 'emergency_updated': {
      store.upsertEmergency(data as Emergency)
      break
    }
    case 'emergency_dispatched': {
      const d = data as Decision
      store.addDecision(d)
      store.upsertEmergency({
        ...(store.emergencies[d.emergency_id] ?? {}),
        id: d.emergency_id,
        assigned_ambulance_id: d.assigned_ambulance_id,
        assigned_hospital_id: d.assigned_hospital_id,
        status: 'EN_ROUTE_TO_PATIENT',
      } as Emergency)
      store.pushNotification({
        type: d.result === 'BREACHED' ? 'warning' : 'success',
        title: `Dispatched — ${URGENCY_LABEL[d.urgency]}`,
        message: `${d.patient_name}: ambulance #${d.assigned_ambulance_id} -> hospital #${d.assigned_hospital_id} (${d.result})`,
      })
      break
    }
    case 'emergency_queued': {
      const d = data as Decision
      store.addDecision(d)
      store.pushNotification({
        type: 'warning',
        title: d.result === 'UNASSIGNED' ? 'Queued — no feasible hospital' : 'Queued — no ambulance available',
        message: `${d.patient_name} (${d.emergency_type})`,
      })
      break
    }
    case 'ambulance_status_changed': {
      store.upsertAmbulance(data as Ambulance)
      break
    }
    case 'ambulance_positions': {
      store.upsertAmbulances(data as Ambulance[])
      break
    }
    case 'hospital_updated': {
      const h = data as Hospital
      store.upsertHospital(h)
      const lowStock = lowStockMedicines(h)
      if (lowStock.length > 0) {
        store.pushNotification({ type: 'warning', title: `${h.name}: low stock`, message: lowStock.join(', ') })
      }
      if (hospitalIsFull(h)) {
        store.pushNotification({ type: 'warning', title: `${h.name} full`, message: '0 beds available' })
      }
      break
    }
    case 'road_blocked': {
      const d = data as { edge: [number, number]; affected_ambulances: unknown[] }
      store.replaceEdgeBlocked(d.edge, true)
      store.pushNotification({
        type: 'warning',
        title: 'Road blocked',
        message: `Edge ${d.edge[0]}-${d.edge[1]} blocked. ${d.affected_ambulances.length} ambulance(s) rerouted.`,
      })
      void refreshAmbulancesOnly()
      break
    }
    case 'road_unblocked': {
      const d = data as { edge: [number, number] }
      store.replaceEdgeBlocked(d.edge, false)
      break
    }
    case 'roads_reset': {
      void loadAllFromBackend()
      break
    }
    case 'sla_risk': {
      const e = data as Emergency
      store.pushNotification({
        type: 'warning',
        title: 'SLA risk',
        message: `${e.patient_name} is approaching its SLA deadline while queued.`,
      })
      break
    }
    default:
      break
  }
}

async function refreshAmbulancesOnly() {
  try {
    const ambulances = await fetchJson<Ambulance[]>('/api/ambulances')
    useAppStore.getState().setAmbulances(ambulances)
  } catch {
    /* ignore */
  }
}

async function refreshStatsLoop() {
  try {
    const stats = await fetchJson<Stats>('/api/stats')
    useAppStore.getState().setStats(stats)
  } catch {
    useAppStore.getState().setBackendConnected(false)
  }
}

export function useWsSync() {
  const wsRef = useRef<WebSocket | null>(null)
  const statsIntervalRef = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false
    let reconnectTimer: number | null = null

    void loadAllFromBackend()

    function connect() {
      if (cancelled) return
      const ws = new WebSocket(WS_URL)
      wsRef.current = ws

      ws.onopen = () => {
        useAppStore.getState().setWsConnected(true)
        void loadAllFromBackend()
      }
      ws.onmessage = (ev) => handleMessage(ev.data)
      ws.onclose = () => {
        useAppStore.getState().setWsConnected(false)
        if (!cancelled) reconnectTimer = window.setTimeout(connect, RECONNECT_DELAY_MS)
      }
      ws.onerror = () => {
        ws.close()
      }
    }

    connect()
    // Periodic stats refresh as a light backstop (not the primary sync path --
    // everything else is push-driven over the socket).
    statsIntervalRef.current = window.setInterval(refreshStatsLoop, 5000)

    return () => {
      cancelled = true
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      if (statsIntervalRef.current) window.clearInterval(statsIntervalRef.current)
      wsRef.current?.close()
    }
  }, [])
}
