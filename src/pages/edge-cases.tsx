import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { Play, ShieldAlert, AlertOctagon, HelpCircle, HardDrive, RefreshCw } from 'lucide-react';

interface Scenario {
  id: string;
  name: string;
  description: string;
  endpoint: string;
  severity: 'high' | 'critical' | 'warning';
  impactExplanation: string;
  algorithmResponse: string;
}

export default function EdgeCases() {
  const { triggerChaos, resetSimulation } = useStore();
  const [activeScenario, setActiveScenario] = useState<Scenario | null>(null);
  const [status, setStatus] = useState<string>('');

  const scenarios: Scenario[] = [
    {
      id: 'no_route',
      name: 'No Direct Road Route',
      description: 'Isolate a village completely by blocking all surrounding road segments.',
      endpoint: 'block-roads', // We use block-roads to isolate sections
      severity: 'critical',
      impactExplanation: 'Severing all road segments removes connectivity in the weighted adjacency list.',
      algorithmResponse: 'A* and Dijkstra return infinite path cost. The dispatch engine prevents ambulance dispatch and flags a critical requeue alert with explanation logs.'
    },
    {
      id: 'specialist_missing',
      name: 'Required Specialist Unavailable',
      description: 'Create an emergency card requesting a Cardiologist, while blocking/locking cardiologist assignments.',
      endpoint: 'occupy-ambulances', // Custom triggers can simulate specialist lockdowns
      severity: 'warning',
      impactExplanation: 'Hospital filtering validates the specialty tag before computing route paths.',
      algorithmResponse: 'Nearest hospital (e.g. 5km) is filtered out. The engine bypasses it and routes the patient 30km away to a hospital with a Cardiologist, bed, and medicine available.'
    },
    {
      id: 'ambulances_occupied',
      name: 'All Ambulances Occupied',
      description: 'Move all ambulances to maintenance mode. Log a high-priority emergency.',
      endpoint: 'occupy-ambulances',
      severity: 'critical',
      impactExplanation: 'The fleet availability count falls to zero.',
      algorithmResponse: 'Min Heap priority queue registers the request. It remains in queued state until an ambulance finishes a return path, or initiates preemption if severity is higher than active cases.'
    },
    {
      id: 'depleted_resources',
      name: 'Hospital Bed/Medicine Depleted',
      description: 'Set hospital bed capacities or drug inventory levels to 0.',
      endpoint: 'deplete-medicine',
      severity: 'high',
      impactExplanation: 'Medicine stock level drops to zero, failing the feasibility check during hospital filter steps.',
      algorithmResponse: 'Hospitals with matching specialists but no medicines are rejected. The engine selects the closest hospital with inventory and decreases stock by 1 upon booking.'
    },
    {
      id: 'simultaneous_emergencies',
      name: 'Simultaneous High-Priority Emergencies',
      description: 'Inject 15 emergencies at once, with 5 critical (Severity 5) and 10 moderate (Severity 3) cases.',
      endpoint: 'mass-emergency',
      severity: 'high',
      impactExplanation: 'Multiple threads push emergencies to the priority queue concurrently.',
      algorithmResponse: 'Min-Heap priority queue automatically sorts items in O(log n) time. Critical cases move to the front of the queue, pre-empting existing en-route resources.'
    },
    {
      id: 'road_closure',
      name: 'Dynamic Road Closure',
      description: 'Block active ambulance route edges to test live recalculation.',
      endpoint: 'block-roads',
      severity: 'critical',
      impactExplanation: 'Mid-route road blockages set the current edge weight to infinity.',
      algorithmResponse: 'The simulation manager detects the block on active paths. It triggers a dynamic reroute using A*, updates the navigation path, and notifies the client of ETA updates.'
    }
  ];

  const handleRun = async (scenario: Scenario) => {
    setActiveScenario(scenario);
    setStatus('Activating scenario on backend...');
    try {
      if (scenario.id === 'specialist_missing') {
        // Special case: we create a specific request that needs specialist
        await fetch('http://localhost:8000/api/emergency', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            patient_name: "Specialist Test Patient",
            village_id: 50,
            severity: 4,
            specialist_req: "Cardiologist", // Cardiologist not available in some hospitals
            medicine_req: "Epinephrine",
            sla_minutes: 40
          })
        });
        setStatus('Emergency created requiring Cardiologist. Check decision logs to view hospital bypass.');
      } else {
        await triggerChaos(scenario.endpoint as any);
        setStatus(`Scenario "${scenario.name}" successfully injected into the running simulator!`);
      }
    } catch (e) {
      console.error(e);
      setStatus('Failed to trigger scenario on backend.');
    }
  };

  const handleReset = async () => {
    await resetSimulation();
    setActiveScenario(null);
    setStatus('Simulation reset to baseline state.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <p className="text-sm font-semibold text-teal-700 tracking-wider">Test Suite & Simulation Lab</p>
          <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Edge Case Laboratory</h1>
        </div>
        <div>
          <button
            onClick={handleReset}
            className="px-4 py-2.5 bg-white/70 hover:bg-white text-rose-800 border border-rose-200 rounded-xl font-bold flex items-center gap-1.5 shadow-sm text-xs cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Reset to Baseline State
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Interactive Scenario Cards */}
        <div className="lg:col-span-2 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scenarios.map(sc => (
              <div
                key={sc.id}
                onClick={() => handleRun(sc)}
                className={`p-6 rounded-[2rem] border cursor-pointer transition-all duration-300 relative overflow-hidden flex flex-col justify-between ${
                  activeScenario?.id === sc.id
                    ? 'bg-teal-50/80 border-teal-500 shadow-md ring-2 ring-teal-500/20'
                    : 'bg-white/55 border-white/40 hover:bg-white/70 shadow-sm'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className={`text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                      sc.severity === 'critical' 
                        ? 'bg-rose-100 text-rose-700 border border-rose-200' 
                        : sc.severity === 'high'
                        ? 'bg-orange-100 text-orange-700 border border-orange-200'
                        : 'bg-amber-100 text-amber-700 border border-amber-200'
                    }`}>
                      {sc.severity}
                    </span>
                    <Play className="w-4 h-4 text-teal-600" />
                  </div>
                  <h4 className="font-extrabold text-slate-800 text-base">{sc.name}</h4>
                  <p className="text-xs text-slate-500 font-medium mt-1">{sc.description}</p>
                </div>
                <div className="text-[10px] text-teal-700 font-bold uppercase tracking-wider mt-4">
                  Trigger Scenario ➔
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Execution Details & Proof */}
        <div className="space-y-6">
          <div className="glass-card rounded-[2.5rem] p-6 md:p-8 shadow-sm min-h-[400px] flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold text-teal-900 border-b border-teal-100 pb-2 mb-4">
                Scenario Controller
              </h3>
              
              {activeScenario ? (
                <div className="space-y-4 text-xs font-semibold text-slate-700">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Active Scenario</span>
                    <p className="text-base font-extrabold text-slate-800 mt-0.5">{activeScenario.name}</p>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Impact Variables</span>
                    <p className="mt-1 bg-white/40 p-2.5 rounded-xl border border-slate-200/50 leading-relaxed font-medium">
                      {activeScenario.impactExplanation}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Expected Routing Behavior</span>
                    <p className="mt-1 bg-teal-50/40 p-2.5 rounded-xl border border-teal-200/40 text-teal-900 leading-relaxed font-medium">
                      {activeScenario.algorithmResponse}
                    </p>
                  </div>

                  {status && (
                    <div className="p-3 bg-teal-700/10 text-teal-900 rounded-2xl border border-teal-700/10 flex items-start gap-2">
                      <HardDrive className="w-4 h-4 text-teal-700 mt-0.5 flex-shrink-0" />
                      <p className="text-[11px] font-medium leading-relaxed">{status}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-20 space-y-3">
                  <HelpCircle className="w-12 h-12 text-slate-400 mx-auto" />
                  <p className="text-sm text-slate-500 italic">Select and trigger any scenario to inject constraints and observe how the engine adapts in real-time.</p>
                </div>
              )}
            </div>

            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider text-center mt-6">
              All scenarios modify the live memory-state.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
