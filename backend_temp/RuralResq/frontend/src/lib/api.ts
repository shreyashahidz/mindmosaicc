import { API_BASE } from '@/lib/utils'

async function post<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!r.ok) {
    const detail = await r.json().catch(() => ({ detail: r.statusText }))
    throw new Error(detail.detail ?? `${path} failed (${r.status})`)
  }
  return r.json() as Promise<T>
}

async function get<T>(path: string): Promise<T> {
  const r = await fetch(`${API_BASE}${path}`)
  if (!r.ok) throw new Error(`${path} failed (${r.status})`)
  return r.json() as Promise<T>
}

export interface EmergencyPayload {
  patient_name: string
  village_node_id: number
  emergency_type: string
  urgency: string
  required_specialist: string | null
  required_medicine: string | null
  sla_seconds: number
}

export const api = {
  createEmergency: (payload: EmergencyPayload) => post('/api/emergency', payload),
  blockRoad: (node_a: number, node_b: number) => post('/api/road/block', { node_a, node_b }),
  unblockRoad: (node_a: number, node_b: number) => post('/api/road/unblock', { node_a, node_b }),
  resetRoads: () => post('/api/road/reset'),
  runScenario: (name: string) => post(`/api/scenario/${name}`),
  resetDemo: () => post('/api/scenario/reset/demo'),
  updateConfig: (payload: Record<string, unknown>) => post('/api/config/update', payload),
  inspect: (entityType: string, entityId: string) => get(`/api/inspect/${entityType}/${entityId}`),
  runBenchmark: (payload: Record<string, unknown>) => post('/api/benchmark/run', payload),
}
