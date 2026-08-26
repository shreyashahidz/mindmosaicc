import { useState } from 'react';
import { useStore, Telemetry } from '@/store/useStore';
import NetworkMap from '@/components/map/network-map';
import { PlusCircle, Activity, Heart, ShieldAlert, Truck, Library, CheckCircle2, RefreshCcw } from 'lucide-react';

export default function ControlCenter() {
  const {
    telemetry,
    graphData,
    ambulances,
    hospitals,
    activeEmergencies,
    queue,
    createEmergency,
    triggerChaos,
    resetSimulation,
    currentUser
  } = useStore();

  // Emergency form states
  const [patientName, setPatientName] = useState('');
  const [villageId, setVillageId] = useState<number | ''>('');
  const [severity, setSeverity] = useState<number>(3);
  const [specialist, setSpecialist] = useState('Cardiologist');
  const [medicine, setMedicine] = useState('Epinephrine');
  const [sla, setSla] = useState<number>(45);

  // Inspector state
  const [inspectedNode, setInspectedNode] = useState<{
    id: number;
    x: number;
    y: number;
    type: string;
    name: string;
    details?: any;
  } | null>(null);

  // Form submission
  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim() || villageId === '') return;
    
    createEmergency({
      patient_name: patientName,
      village_id: Number(villageId),
      severity,
      specialist_req: specialist,
      medicine_req: medicine,
      sla_minutes: sla
    });

    // Reset
    setPatientName('');
    setSla(45);
  };

  // Extract villages for dropdown
  const villages = graphData
    ? graphData.nodes.filter(n => n[3] === 2).map(n => ({ id: n[0], name: n[4] }))
    : [];

  const handleNodeSelect = (node: any) => {
    setInspectedNode(node);
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <p className="text-sm font-semibold text-teal-700 tracking-wider">Welcome back, {currentUser?.username || 'Operator'} 👋</p>
          <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Emergency Control Center</h1>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => resetSimulation()}
            className="px-4 py-2.5 bg-white/70 hover:bg-white text-teal-800 border border-teal-200 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-all transform active:scale-95 cursor-pointer"
          >
            <RefreshCcw className="w-4 h-4" />
            Reset State
          </button>
        </div>
      </div>

      {/* Telemetry statistics panel (Matches upper right tiles in image) */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        <div className="glass-card rounded-2xl p-4 flex flex-col justify-between">
          <p className="text-xs font-semibold text-slate-500 uppercase">Active Dispatches</p>
          <div className="flex justify-between items-end mt-2">
            <span className="text-2xl font-black text-slate-800">{telemetry?.active_emergencies ?? 0}</span>
            <Activity className="w-5 h-5 text-teal-600 stroke-[2.5]" />
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 flex flex-col justify-between">
          <p className="text-xs font-semibold text-slate-500 uppercase">SLA Compliance</p>
          <div className="flex justify-between items-end mt-2">
            <span className="text-2xl font-black text-emerald-700">
              {(telemetry?.sla_success_rate ?? 100).toFixed(1)}%
            </span>
            <CheckCircle2 className="w-5 h-5 text-emerald-600 stroke-[2.5]" />
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 flex flex-col justify-between">
          <p className="text-xs font-semibold text-slate-500 uppercase">Avg Response Time</p>
          <div className="flex justify-between items-end mt-2">
            <span className="text-2xl font-black text-slate-800">
              {(telemetry?.average_response_time ?? 0).toFixed(1)}m
            </span>
            <span className="text-xs text-slate-400 font-bold">ETA</span>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 flex flex-col justify-between">
          <p className="text-xs font-semibold text-slate-500 uppercase">Ambulances Busy</p>
          <div className="flex justify-between items-end mt-2">
            <span className="text-2xl font-black text-orange-700">
              {telemetry?.occupied_ambulances ?? 0} / {Object.keys(ambulances).length}
            </span>
            <Truck className="w-5 h-5 text-orange-600 stroke-[2.5]" />
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 flex flex-col justify-between">
          <p className="text-xs font-semibold text-slate-500 uppercase">Available Beds</p>
          <div className="flex justify-between items-end mt-2">
            <span className="text-2xl font-black text-slate-800">
              {telemetry?.available_beds ?? 0}
            </span>
            <Library className="w-5 h-5 text-teal-800 stroke-[2.5]" />
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 flex flex-col justify-between col-span-2 lg:col-span-1">
          <p className="text-xs font-semibold text-slate-500 uppercase">Critical Level 5</p>
          <div className="flex justify-between items-end mt-2">
            <span className="text-2xl font-black text-rose-700">{telemetry?.critical_emergencies ?? 0}</span>
            <ShieldAlert className="w-5 h-5 text-rose-600 stroke-[2.5]" />
          </div>
        </div>
      </div>

      {/* Main content area */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 cols: Map and Inspectors */}
        <div className="lg:col-span-2 space-y-6 flex flex-col">
          {/* Map canvas */}
          <div className="h-[550px] w-full relative">
            <NetworkMap onNodeSelect={handleNodeSelect} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Inspector Details */}
            <div className="glass-card rounded-[2rem] p-6 shadow-sm flex flex-col justify-between min-h-[220px]">
              <div>
                <h3 className="text-lg font-bold text-teal-900 border-b border-teal-100 pb-2 mb-3">Node Inspector</h3>
                {inspectedNode ? (
                  <div className="space-y-2 text-sm text-slate-700">
                    <p className="font-semibold text-slate-800">Name: <span className="font-bold text-teal-800">{inspectedNode.name}</span></p>
                    <p>Type: <span className="capitalize font-bold text-slate-800">{inspectedNode.type}</span></p>
                    <p>Coordinates: <span className="font-mono text-xs font-bold text-slate-800">({inspectedNode.x.toFixed(1)}, {inspectedNode.y.toFixed(1)})</span></p>
                    
                    {inspectedNode.type === 'hospital' && inspectedNode.details && (
                      <div className="mt-3 pt-3 border-t border-slate-200/50 space-y-1 bg-teal-50/30 p-2.5 rounded-xl">
                        <p className="font-semibold">Beds: <span className="font-bold text-teal-700">{inspectedNode.details.beds_available} available</span> / {inspectedNode.details.beds_total} total</p>
                        <p className="font-semibold">Specialists: <span className="text-slate-600 text-xs">{inspectedNode.details.specialists.join(', ')}</span></p>
                        <p className="font-semibold">Medicine inventory:</p>
                        <div className="grid grid-cols-2 gap-1 text-[11px] font-mono mt-1 text-slate-600">
                          {Object.entries(inspectedNode.details.medicines).map(([med, stock]) => (
                            <span key={med} className={Number(stock) === 0 ? 'text-red-500 font-bold' : ''}>
                              {med}: {stock as number}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {inspectedNode.type === 'village' && (
                      <div className="mt-3">
                        <button
                          onClick={() => {
                            setVillageId(inspectedNode.id);
                          }}
                          className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          Dispatch to this Village
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 italic mt-4">Click any node (hospital or village) on the map above to inspect live resources and inventories.</p>
                )}
              </div>
            </div>

            {/* Simulation controls */}
            <div className="glass-card rounded-[2rem] p-6 shadow-sm min-h-[220px]">
              <h3 className="text-lg font-bold text-rose-900 border-b border-rose-100/50 pb-2 mb-3">Chaos Mode Simulation</h3>
              <p className="text-xs text-slate-500 mb-4 font-medium">Inject system anomalies to evaluate routing resilience.</p>
              
              <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                <button
                  onClick={() => triggerChaos('mass-emergency')}
                  className="py-3 px-2 text-center rounded-xl border border-rose-200 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 cursor-pointer"
                >
                  Mass Emergency
                </button>
                <button
                  onClick={() => triggerChaos('block-roads')}
                  className="py-3 px-2 text-center rounded-xl border border-amber-200 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 cursor-pointer"
                >
                  Block Road Node
                </button>
                <button
                  onClick={() => triggerChaos('occupy-ambulances')}
                  className="py-3 px-2 text-center rounded-xl border border-slate-200 bg-slate-500/10 hover:bg-slate-500/20 text-slate-700 cursor-pointer"
                >
                  Occupy Fleet
                </button>
                <button
                  onClick={() => triggerChaos('fill-hospitals')}
                  className="py-3 px-2 text-center rounded-xl border border-orange-200 bg-orange-500/10 hover:bg-orange-500/20 text-orange-700 cursor-pointer"
                >
                  Fill Hospital Beds
                </button>
                <button
                  onClick={() => triggerChaos('deplete-medicine')}
                  className="py-3 px-2 text-center rounded-xl border border-red-200 bg-red-500/10 hover:bg-red-500/20 text-red-700 col-span-2 cursor-pointer"
                >
                  Deplete Medicine Supplies
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right 1 col: Dispatch Controls & Queues */}
        <div className="space-y-6">
          {/* Create Emergency Form */}
          <div className="glass-card rounded-[2rem] p-6 shadow-sm">
            <h3 className="text-lg font-bold text-teal-900 border-b border-teal-100 pb-2 mb-4 flex items-center gap-1.5">
              <PlusCircle className="w-5 h-5 text-teal-700" />
              Log Emergency Request
            </h3>
            
            <form onSubmit={handleCreate} className="space-y-4 text-xs font-semibold text-slate-700">
              <div>
                <label className="block mb-1">Patient Name</label>
                <input
                  type="text"
                  value={patientName}
                  onChange={e => setPatientName(e.target.value)}
                  placeholder="Patient Name"
                  required
                  className="w-full p-2.5 rounded-xl border border-white/50 glass-input text-slate-800 font-medium"
                />
              </div>

              <div>
                <label className="block mb-1">Village Location</label>
                <select
                  value={villageId}
                  onChange={e => setVillageId(e.target.value ? Number(e.target.value) : '')}
                  required
                  className="w-full p-2.5 rounded-xl border border-white/50 bg-white/40 text-slate-800 font-medium"
                >
                  <option value="">Select Target Village</option>
                  {villages.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.name} (Node {v.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1">Urgency Severity</label>
                  <select
                    value={severity}
                    onChange={e => setSeverity(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border border-white/50 bg-white/40 text-slate-800 font-medium"
                  >
                    <option value="1">1 - Mild</option>
                    <option value="2">2 - Moderate</option>
                    <option value="3">3 - Urgent</option>
                    <option value="4">4 - Severe</option>
                    <option value="5">5 - Critical</option>
                  </select>
                </div>

                <div>
                  <label className="block mb-1">SLA Target (Mins)</label>
                  <input
                    type="number"
                    value={sla}
                    onChange={e => setSla(Number(e.target.value))}
                    min="10"
                    max="180"
                    required
                    className="w-full p-2.5 rounded-xl border border-white/50 glass-input text-slate-800 font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1">Specialist Req.</label>
                  <select
                    value={specialist}
                    onChange={e => setSpecialist(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-white/50 bg-white/40 text-slate-800 font-medium"
                  >
                    <option value="Cardiologist">Cardiologist</option>
                    <option value="Neurologist">Neurologist</option>
                    <option value="Trauma Surgeon">Trauma Surgeon</option>
                    <option value="Pediatrician">Pediatrician</option>
                  </select>
                </div>

                <div>
                  <label className="block mb-1">Medicine Req.</label>
                  <select
                    value={medicine}
                    onChange={e => setMedicine(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-white/50 bg-white/40 text-slate-800 font-medium"
                  >
                    <option value="Epinephrine">Epinephrine</option>
                    <option value="Atropine">Atropine</option>
                    <option value="Aspirin">Aspirin</option>
                    <option value="Insulin">Insulin</option>
                    <option value="Antibiotics">Antibiotics</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl shadow-lg transition-colors cursor-pointer text-sm"
              >
                Insert Emergency Into Priority Heap
              </button>
            </form>
          </div>

          {/* Active Heap Priority Queue */}
          <div className="glass-card rounded-[2rem] p-6 shadow-sm flex-1 flex flex-col justify-between max-h-[350px]">
            <div>
              <h3 className="text-lg font-bold text-teal-900 border-b border-teal-100 pb-2 mb-3">
                Priority Queue (O(log n) Heap)
              </h3>
              <div className="overflow-y-auto custom-scrollbar pr-1 max-h-[220px] space-y-2 mt-2">
                {queue.length === 0 ? (
                  <p className="text-sm text-slate-500 italic text-center py-4">No emergencies currently in queue.</p>
                ) : (
                  queue.map((item, idx) => (
                    <div
                      key={`${item.id}-${idx}`}
                      className={`p-3 rounded-xl border flex items-center justify-between transition-all ${
                        item.severity === 5
                          ? 'bg-rose-50 border-rose-200 text-rose-900 animate-pulse'
                          : 'bg-white/40 border-slate-100 text-slate-800'
                      }`}
                    >
                      <div>
                        <p className="font-bold text-xs">{item.patient_name}</p>
                        <p className="text-[10px] text-slate-500 font-semibold">{item.village_name}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                          item.severity === 5 ? 'bg-rose-600 text-white' : 'bg-slate-200 text-slate-700'
                        }`}>
                          Sev {item.severity}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">#{idx + 1}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
