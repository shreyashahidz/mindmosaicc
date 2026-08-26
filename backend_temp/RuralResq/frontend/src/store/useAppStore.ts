import { create } from 'zustand'
import type {
  Ambulance,
  Decision,
  Emergency,
  GraphEdge,
  GraphNode,
  Hospital,
  SimulationConfig,
  Stats,
  ToastNotification,
} from '@/lib/types'

export type InspectTarget = { type: 'village' | 'hospital' | 'ambulance' | 'road'; id: string } | null

interface AppState {
  backendConnected: boolean
  wsConnected: boolean
  regenerating: boolean

  nodes: GraphNode[]
  edges: GraphEdge[]
  hospitals: Record<number, Hospital>
  ambulances: Record<number, Ambulance>
  ambulanceUpdatedAt: Record<number, number>
  emergencies: Record<number, Emergency>
  decisions: Decision[]
  stats: Stats | null
  config: SimulationConfig | null

  notifications: ToastNotification[]
  inspected: InspectTarget
  lastDispatch: Decision | null

  setBackendConnected: (v: boolean) => void
  setWsConnected: (v: boolean) => void
  setRegenerating: (v: boolean) => void

  setGraph: (nodes: GraphNode[], edges: GraphEdge[]) => void
  setHospitals: (list: Hospital[]) => void
  setAmbulances: (list: Ambulance[]) => void
  setEmergencies: (list: Emergency[]) => void
  upsertHospital: (h: Hospital) => void
  upsertAmbulance: (a: Ambulance) => void
  upsertAmbulances: (list: Ambulance[]) => void
  upsertEmergency: (e: Emergency) => void

  setDecisions: (list: Decision[]) => void
  addDecision: (d: Decision) => void

  setStats: (s: Stats) => void
  setConfig: (c: SimulationConfig) => void

  pushNotification: (n: Omit<ToastNotification, 'id' | 'createdAt'>) => void
  dismissNotification: (id: string) => void

  setInspected: (t: InspectTarget) => void

  replaceEdgeBlocked: (edgeKey: [number, number], blocked: boolean) => void
}

export const useAppStore = create<AppState>((set, get) => ({
  backendConnected: false,
  wsConnected: false,
  regenerating: false,

  nodes: [],
  edges: [],
  hospitals: {},
  ambulances: {},
  ambulanceUpdatedAt: {},
  emergencies: {},
  decisions: [],
  stats: null,
  config: null,

  notifications: [],
  inspected: null,
  lastDispatch: null,

  setBackendConnected: (v) => set({ backendConnected: v }),
  setWsConnected: (v) => set({ wsConnected: v }),
  setRegenerating: (v) => set({ regenerating: v }),

  setGraph: (nodes, edges) => set({ nodes, edges }),
  setHospitals: (list) => set({ hospitals: Object.fromEntries(list.map((h) => [h.id, h])) }),
  setAmbulances: (list) =>
    set({
      ambulances: Object.fromEntries(list.map((a) => [a.id, a])),
      ambulanceUpdatedAt: Object.fromEntries(list.map((a) => [a.id, Date.now()])),
    }),
  setEmergencies: (list) => set({ emergencies: Object.fromEntries(list.map((e) => [e.id, e])) }),

  upsertHospital: (h) => set((s) => ({ hospitals: { ...s.hospitals, [h.id]: h } })),
  upsertAmbulance: (a) =>
    set((s) => ({
      ambulances: { ...s.ambulances, [a.id]: a },
      ambulanceUpdatedAt: { ...s.ambulanceUpdatedAt, [a.id]: Date.now() },
    })),
  upsertAmbulances: (list) =>
    set((s) => {
      const next = { ...s.ambulances }
      const nextUpdated = { ...s.ambulanceUpdatedAt }
      const now = Date.now()
      for (const a of list) {
        next[a.id] = a
        nextUpdated[a.id] = now
      }
      return { ambulances: next, ambulanceUpdatedAt: nextUpdated }
    }),
  upsertEmergency: (e) => set((s) => ({ emergencies: { ...s.emergencies, [e.id]: e } })),

  setDecisions: (list) => set({ decisions: list }),
  addDecision: (d) =>
    set((s) => ({
      decisions: [d, ...s.decisions.filter((x) => x.decision_id !== d.decision_id)],
      lastDispatch: d,
    })),

  setStats: (stats) => set({ stats }),
  setConfig: (config) => set({ config }),

  pushNotification: (n) =>
    set((s) => ({
      notifications: [
        { ...n, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, createdAt: Date.now() },
        ...s.notifications,
      ].slice(0, 20),
    })),
  dismissNotification: (id) => set((s) => ({ notifications: s.notifications.filter((n) => n.id !== id) })),

  setInspected: (t) => set({ inspected: t }),

  replaceEdgeBlocked: ([a, b], blocked) =>
    set((s) => ({
      edges: s.edges.map((e) => ((e.from_id === a && e.to_id === b) || (e.from_id === b && e.to_id === a) ? { ...e, blocked } : e)),
    })),
}))

// Convenience selectors usable outside React (e.g. inside the ws hook)
export const getStore = () => useAppStore.getState()
