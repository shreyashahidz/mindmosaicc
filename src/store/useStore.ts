import { create } from 'zustand';

export interface Telemetry {
  active_emergencies: number;
  critical_emergencies: number;
  available_ambulances: number;
  occupied_ambulances: number;
  available_beds: number;
  total_dispatches: number;
  successful_dispatches: number;
  failed_dispatches: number;
  sla_success_rate: number;
  average_response_time: number;
  average_waiting_time: number;
  routes_calculated: number;
  reroutes: number;
}

export interface Ambulance {
  id: string;
  name: string;
  current_node_id: number;
  x: number;
  y: number;
  status: 'available' | 'en_route_patient' | 'en_route_hospital' | 'returning' | 'maintenance';
  active_emergency_id: string | null;
  destination_node_id: number | null;
  path: number[];
  path_index: number;
}

export interface Emergency {
  id: string;
  patient_name: string;
  village_id: number;
  severity: number;
  specialist_req: string;
  medicine_req: string;
  sla_minutes: number;
  status: 'queued' | 'dispatched' | 'en_route_patient' | 'en_route_hospital' | 'completed' | 'failed';
  assigned_ambulance: string | null;
  assigned_hospital: number | null;
  route_to_patient: number[];
  route_to_hospital: number[];
  eta_minutes: number;
  trace_log: string[];
}

export interface QueueItem {
  id: string;
  patient_name: string;
  severity: number;
  village_name: string;
}

export interface Hospital {
  id: number;
  name: string;
  beds_total: number;
  beds_available: number;
  specialists: string[];
  medicines: Record<string, number>;
}

export interface User {
  username: string;
  role: 'Dispatcher' | 'Doctor' | 'Hospital Admin' | 'System Admin';
}

interface AppState {
  // Navigation & User Auth
  activePage: string;
  currentUser: User | null;
  
  // Real-time telemetry & simulation states
  telemetry: Telemetry | null;
  ambulances: Record<string, Ambulance>;
  activeEmergencies: Record<string, Emergency>;
  queue: QueueItem[];
  blockedRoads: [number, number][];
  hospitals: Record<number, Hospital>;
  
  // Large static graph structure
  graphData: {
    nodes: [number, number, number, number, string][]; // [id, x, y, type_code, name]
    edges: [number, number, number, number][]; // [u, v, c_code, dist]
  } | null;
  graphLoaded: boolean;
  graphLoading: boolean;
  
  // Connectivity
  isConnected: boolean;
  ws: WebSocket | null;
  
  // Actions
  setActivePage: (page: string) => void;
  login: (username: string, role: User['role']) => void;
  logout: () => void;
  loadGraph: () => Promise<void>;
  connectWebSocket: () => void;
  
  // API triggers
  createEmergency: (data: {
    patient_name: string;
    village_id: number;
    severity: number;
    specialist_req: string;
    medicine_req: string;
    sla_minutes: number;
  }) => Promise<void>;
  toggleRoadBlock: (u: number, v: number, block: boolean) => Promise<void>;
  triggerChaos: (type: 'mass-emergency' | 'occupy-ambulances' | 'fill-hospitals' | 'deplete-medicine' | 'block-roads') => Promise<void>;
  resetSimulation: () => Promise<void>;
  updateSettings: (config: { num_nodes: number; num_edges: number; simulation_speed: number }) => Promise<void>;
}

export const useStore = create<AppState>((set, get) => ({
  activePage: 'landing',
  currentUser: { username: 'Shreya', role: 'Hospital Admin' },
  
  telemetry: null,
  ambulances: {},
  activeEmergencies: {},
  queue: [],
  blockedRoads: [],
  hospitals: {},
  
  graphData: null,
  graphLoaded: false,
  graphLoading: false,
  isConnected: false,
  ws: null,

  setActivePage: (page) => set({ activePage: page }),
  
  login: (username, role) => {
    set({ currentUser: { username, role }, activePage: 'landing' });
  },
  
  logout: () => {
    set({ currentUser: null, activePage: 'login' });
  },

  loadGraph: async () => {
    if (get().graphLoaded || get().graphLoading) return;
    set({ graphLoading: true });
    try {
      const response = await fetch('http://localhost:8000/api/graph');
      const data = await response.json();
      set({ graphData: data, graphLoaded: true, graphLoading: false });
    } catch (e) {
      console.error("Error loading graph structure:", e);
      set({ graphLoading: false });
    }
  },

  connectWebSocket: () => {
    const existingWs = get().ws;
    if (existingWs) {
      existingWs.close();
    }
    
    const ws = new WebSocket('ws://localhost:8000/ws');
    
    ws.onopen = () => {
      set({ isConnected: true, ws });
    };
    
    ws.onmessage = (event) => {
      try {
        const state = JSON.parse(event.data);
        set({
          telemetry: state.telemetry,
          ambulances: state.ambulances,
          activeEmergencies: state.active_emergencies,
          queue: state.queue,
          blockedRoads: state.blocked_roads,
          hospitals: state.hospitals
        });
      } catch (e) {
        console.error("Error parsing websocket message:", e);
      }
    };
    
    ws.onclose = () => {
      set({ isConnected: false, ws: null });
      // Retry connection after 3 seconds
      setTimeout(() => {
        get().connectWebSocket();
      }, 3000);
    };
    
    ws.onerror = (e) => {
      console.error("WebSocket error:", e);
      ws.close();
    };
  },

  createEmergency: async (data) => {
    try {
      await fetch('http://localhost:8000/api/emergency', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    } catch (e) {
      console.error("Failed to create emergency:", e);
    }
  },

  toggleRoadBlock: async (u, v, block) => {
    const endpoint = block ? 'block' : 'unblock';
    try {
      await fetch(`http://localhost:8000/api/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ u, v }),
      });
    } catch (e) {
      console.error(`Failed to ${endpoint} road block:`, e);
    }
  },

  triggerChaos: async (type) => {
    try {
      await fetch(`http://localhost:8000/api/chaos/${type}`, {
        method: 'POST',
      });
    } catch (e) {
      console.error(`Failed to trigger chaos scenario ${type}:`, e);
    }
  },

  resetSimulation: async () => {
    try {
      await fetch('http://localhost:8000/api/reset', { method: 'POST' });
    } catch (e) {
      console.error("Failed to reset simulation:", e);
    }
  },

  updateSettings: async (config) => {
    try {
      await fetch('http://localhost:8000/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
    } catch (e) {
      console.error("Failed to update settings:", e);
    }
  }
}));
