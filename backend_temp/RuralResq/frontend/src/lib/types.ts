// Mirrors backend/app/serializers.py exactly -- keep these in sync.

export type AmbulanceStatus = 'AVAILABLE' | 'EN_ROUTE' | 'BUSY' | 'RETURNING' | 'MAINTENANCE'
export type EmergencyStatus =
  | 'QUEUED'
  | 'UNASSIGNED'
  | 'DISPATCHED'
  | 'EN_ROUTE_TO_PATIENT'
  | 'TRANSPORTING'
  | 'COMPLETED'
export type UrgencyLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
export type SlaResult = 'MET' | 'AT_RISK' | 'BREACHED' | 'QUEUED' | 'UNASSIGNED'

export const SPECIALTIES = ['cardiologist', 'neurologist', 'general', 'pediatrician', 'orthopedic'] as const
export const MEDICINES = ['antivenom', 'insulin', 'blood_o_neg', 'oxygen', 'antibiotics'] as const

export interface GraphNode {
  id: number
  lat: number
  lon: number
  kind: 'village' | 'hospital' | 'ambulance_base'
  name: string | null
}

export interface GraphEdge {
  from_id: number
  to_id: number
  distance_km: number
  road_condition: number
  base_speed_kmh: number
  traffic_penalty: number
  blocked: boolean
  weight_s: number
}

export interface Hospital {
  id: number
  node_id: number
  name: string
  specialists: Record<string, number>
  beds_available: number
  beds_total: number
  medicine_stock: Record<string, number>
  medicine_reserved: Record<string, number>
  medicine_available: Record<string, number>
  current_load: number
  estimated_queue_delay_s: number
}

export interface Ambulance {
  id: number
  node_id: number
  base_node_id: number
  status: AmbulanceStatus
  assigned_emergency_id: number | null
  route: number[]
  route_progress: number
  eta_s: number
  destination_node_id: number | null
}

export interface Emergency {
  id: number
  patient_name: string
  node_id: number
  emergency_type: string
  urgency: UrgencyLevel
  required_specialist: string | null
  required_medicine: string | null
  created_at: number
  sla_seconds: number
  status: EmergencyStatus
  assigned_hospital_id: number | null
  assigned_ambulance_id: number | null
  elapsed_wait_s: number
  reason: string | null
}

export interface DecisionTraceStep {
  step: string
  [key: string]: unknown
}

export interface Decision {
  decision_id: number
  emergency_id: number
  patient_name: string
  emergency_type: string
  urgency: UrgencyLevel
  timestamp: number
  result: SlaResult
  assigned_ambulance_id: number | null
  assigned_hospital_id: number | null
  trace: DecisionTraceStep[]
}

export interface Stats {
  nodes: number
  villages: number
  hospitals: number
  ambulances: number
  edges: number
  active_emergencies: number
  total_emergencies_handled: number
  decisions_logged: number
  uptime_s: number
  ambulance_status_counts: Record<string, number>
  emergency_status_counts: Record<string, number>
  sla_result_counts: Record<string, number>
  beds_available_total: number
  beds_total: number
  blocked_edges: number
  queue_length: number
  simulation_running: boolean
}

export interface SimulationConfig {
  num_villages: number
  num_hospitals: number
  num_ambulances: number
  k: number
  seed: number
  concurrent_emergency_request_count: number
  road_closure_frequency: number
  beds_min: number
  beds_max: number
  medicine_baseline: number | null
  simulation_speed: number
}

export interface ToastNotification {
  id: string
  type: string
  title: string
  message: string
  createdAt: number
}
