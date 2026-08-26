import { useState } from 'react';
import { HelpCircle, ChevronRight, Play, RotateCcw, ArrowRight, Shield } from 'lucide-react';

interface VisNode {
  id: string;
  name: string;
  x: number;
  y: number;
}

interface VisEdge {
  u: string;
  v: string;
  weight: number;
}

export default function HowItWorks() {
  // Step visualizer state
  const [step, setStep] = useState<number>(0);
  
  const nodes: VisNode[] = [
    { id: 'A', name: 'Start (Village)', x: 50, y: 150 },
    { id: 'B', name: 'Junction B', x: 150, y: 70 },
    { id: 'C', name: 'Junction C', x: 150, y: 230 },
    { id: 'D', name: 'Junction D', x: 280, y: 70 },
    { id: 'E', name: 'Junction E', x: 280, y: 230 },
    { id: 'F', name: 'End (Hospital)', x: 380, y: 150 },
  ];

  const edges: VisEdge[] = [
    { u: 'A', v: 'B', weight: 4 },
    { u: 'A', v: 'C', weight: 2 },
    { u: 'B', v: 'C', weight: 1 },
    { u: 'B', v: 'D', weight: 5 },
    { u: 'C', v: 'E', weight: 8 },
    { u: 'D', v: 'E', weight: 2 },
    { u: 'D', v: 'F', weight: 3 },
    { u: 'E', v: 'F', weight: 1 },
  ];

  // Visualizer step descriptions
  const steps = [
    {
      title: 'Initialize Dijkstra',
      desc: 'Set Start Node (A) distance = 0, others = ∞. Push A to Min-Heap.',
      activeNodes: ['A'],
      inQueue: ['A'],
      relaxed: [] as string[],
      currentEdge: null as string | null,
      distances: { A: 0, B: '∞', C: '∞', D: '∞', E: '∞', F: '∞' }
    },
    {
      title: 'Relax Neighbors of A',
      desc: 'Extract A. Relax B (dist = 4), C (dist = 2). Push B, C to Min-Heap. Mark A as Relaxed.',
      activeNodes: ['B', 'C'],
      inQueue: ['B', 'C'],
      relaxed: ['A'],
      currentEdge: 'A-B',
      distances: { A: 0, B: 4, C: 2, D: '∞', E: '∞', F: '∞' }
    },
    {
      title: 'Extract Minimum (C)',
      desc: 'Extract C (dist 2 is smaller than B dist 4). Relax B (dist via C is 2 + 1 = 3, smaller than 4!). Update B dist to 3. Relax E (dist = 2 + 8 = 10). Push E. Mark C as Relaxed.',
      activeNodes: ['C'],
      inQueue: ['B', 'E'],
      relaxed: ['A', 'C'],
      currentEdge: 'C-B',
      distances: { A: 0, B: 3, C: 2, D: '∞', E: 10, F: '∞' }
    },
    {
      title: 'Extract Minimum (B)',
      desc: 'Extract B (dist 3). Relax D (dist = 3 + 5 = 8). Push D. Mark B as Relaxed.',
      activeNodes: ['B'],
      inQueue: ['E', 'D'],
      relaxed: ['A', 'C', 'B'],
      currentEdge: 'B-D',
      distances: { A: 0, B: 3, C: 2, D: 8, E: 10, F: '∞' }
    },
    {
      title: 'Extract Minimum (D)',
      desc: 'Extract D (dist 8). Relax E (dist via D is 8 + 2 = 10, equal, no update). Relax F (dist = 8 + 3 = 11). Push F. Mark D as Relaxed.',
      activeNodes: ['D'],
      inQueue: ['E', 'F'],
      relaxed: ['A', 'C', 'B', 'D'],
      currentEdge: 'D-F',
      distances: { A: 0, B: 3, C: 2, D: 8, E: 10, F: 11 }
    },
    {
      title: 'Extract Minimum (E)',
      desc: 'Extract E (dist 10). Relax F (dist via E is 10 + 1 = 11, equal). Mark E as Relaxed.',
      activeNodes: ['E'],
      inQueue: ['F'],
      relaxed: ['A', 'C', 'B', 'D', 'E'],
      currentEdge: 'E-F',
      distances: { A: 0, B: 3, C: 2, D: 8, E: 10, F: 11 }
    },
    {
      title: 'Target Reached (F)',
      desc: 'Extract F. Target reached! Backtrack parents to construct optimal path: A -> C -> B -> D -> F (dist = 11).',
      activeNodes: ['F'],
      inQueue: [] as string[],
      relaxed: ['A', 'C', 'B', 'D', 'E', 'F'],
      currentEdge: null,
      distances: { A: 0, B: 3, C: 2, D: 8, E: 10, F: 11 },
      shortestPath: ['A', 'C', 'B', 'D', 'F']
    }
  ];

  const currStep = steps[step];

  const handleNext = () => {
    if (step < steps.length - 1) setStep(prev => prev + 1);
  };

  const handleReset = () => {
    setStep(0);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-teal-700 tracking-wider">How It Works</p>
        <h1 className="text-3xl font-bold text-slate-800 tracking-tight">System Algorithms & Logic</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Explanations of core logic */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-card rounded-[2.5rem] p-6 md:p-8 shadow-sm space-y-6">
            <h3 className="text-xl font-bold text-teal-900 border-b border-teal-100 pb-2">
              Routing & Allocation Logic
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-600 font-semibold leading-relaxed">
              <div className="space-y-3">
                <div className="p-4 bg-teal-50/50 rounded-2xl border border-teal-100/50">
                  <h4 className="font-extrabold text-teal-900 mb-1">1. Graph Representation</h4>
                  <p>Road systems are parsed as weighted directed/undirected graphs $G = (V, E)$. Node parameters store GPS coordinates, while edge weights represent base travel times adjusted for pavement condition penalties.</p>
                </div>

                <div className="p-4 bg-teal-50/50 rounded-2xl border border-teal-100/50">
                  <h4 className="font-extrabold text-teal-900 mb-1">2. Hospital Feasibility Filtering</h4>
                  <p>Before dispatching, the engine removes hospitals that lack beds, required medicine stock, or required specialists. Distance calculations are only performed on hospitals that pass this initial filter.</p>
                </div>

                <div className="p-4 bg-teal-50/50 rounded-2xl border border-teal-100/50">
                  <h4 className="font-extrabold text-teal-900 mb-1">3. Optimal Cost Optimization</h4>
                  <p>Hospitals are evaluated based on a cost function:
                  <span className="block font-mono text-teal-700 font-bold mt-1 text-center bg-white/60 p-1.5 rounded-lg border border-teal-100">Cost = Travel Time + Wait Time + SLA Risk Penalty</span>
                  The hospital with the lowest score is selected.</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="p-4 bg-teal-50/50 rounded-2xl border border-teal-100/50">
                  <h4 className="font-extrabold text-teal-900 mb-1">4. O(log n) Heap Priority Queue</h4>
                  <p>Requests are queued in a Min-Heap based on urgency and wait times. Insertion and extraction operate in $O(\log n)$ time, moving critical emergencies (Severity 5) to the head of the dispatch queue.</p>
                </div>

                <div className="p-4 bg-teal-50/50 rounded-2xl border border-teal-100/50">
                  <h4 className="font-extrabold text-teal-900 mb-1">5. Dynamic Fleet Re-allocation</h4>
                  <p>Critical cases can trigger ambulance preemption. If all ambulances are busy, the engine preempts an ambulance currently en route to a low-priority patient and re-routes it to the higher-priority case.</p>
                </div>

                <div className="p-4 bg-teal-50/50 rounded-2xl border border-teal-100/50">
                  <h4 className="font-extrabold text-teal-900 mb-1">6. Dynamic Road Rerouting</h4>
                  <p>If a road blockage is injected, edge weight is set to infinity. The simulator triggers an A* search on active routes, updates coordinates paths, and alerts the operator with ETA modifications.</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Col: Step-by-Step path visualizer */}
        <div className="space-y-6">
          <div className="glass-card rounded-[2.5rem] p-6 md:p-8 shadow-sm flex flex-col justify-between min-h-[500px]">
            <div>
              <h3 className="text-lg font-bold text-teal-900 border-b border-teal-100 pb-2 mb-4">
                Dijkstra Trace Visualizer
              </h3>

              {/* SVG Map of 6 nodes */}
              <div className="bg-slate-900/10 rounded-2xl border border-teal-100/30 p-2 relative h-[220px]">
                <svg viewBox="0 0 420 300" className="w-full h-full">
                  {/* Draw edges first */}
                  {edges.map((e, idx) => {
                    const uNode = nodes.find(n => n.id === e.u)!;
                    const vNode = nodes.find(n => n.id === e.v)!;
                    
                    const isCurrent = currStep.currentEdge === `${e.u}-${e.v}` || currStep.currentEdge === `${e.v}-${e.u}`;
                    const inShortestPath = currStep.shortestPath?.includes(e.u) && currStep.shortestPath?.includes(e.v) && 
                      Math.abs(currStep.shortestPath.indexOf(e.u) - currStep.shortestPath.indexOf(e.v)) === 1;

                    return (
                      <g key={idx}>
                        <line
                          x1={uNode.x}
                          y1={uNode.y}
                          x2={vNode.x}
                          y2={vNode.y}
                          stroke={inShortestPath ? '#10b981' : isCurrent ? '#f59e0b' : '#94a3b8'}
                          strokeWidth={inShortestPath ? 4 : isCurrent ? 3 : 1.5}
                          className="transition-all duration-300"
                        />
                        {/* Edge weight label */}
                        <rect
                          x={(uNode.x + vNode.x)/2 - 8}
                          y={(uNode.y + vNode.y)/2 - 8}
                          width="16"
                          height="16"
                          rx="4"
                          fill="#f8fafc"
                          stroke="#e2e8f0"
                          strokeWidth="1"
                        />
                        <text
                          x={(uNode.x + vNode.x)/2}
                          y={(uNode.y + vNode.y)/2 + 4}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="bold"
                          fill="#475569"
                        >
                          {e.weight}
                        </text>
                      </g>
                    );
                  })}

                  {/* Draw nodes */}
                  {nodes.map(n => {
                    const isActive = currStep.activeNodes.includes(n.id);
                    const isInQ = currStep.inQueue.includes(n.id);
                    const isRelaxed = currStep.relaxed.includes(n.id);
                    
                    let fillColor = '#94a3b8'; // default
                    if (isRelaxed) fillColor = '#10b981'; // relaxed - green
                    else if (isActive) fillColor = '#ef4444'; // active - red
                    else if (isInQ) fillColor = '#f59e0b'; // in Queue - orange

                    return (
                      <g key={n.id} className="transition-all duration-300">
                        <circle
                          cx={n.x}
                          cy={n.y}
                          r={16}
                          fill={fillColor}
                          stroke="#ffffff"
                          strokeWidth="2.5"
                          className="shadow-sm"
                        />
                        <text
                          x={n.x}
                          y={n.y + 4}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="10"
                          fontWeight="black"
                        >
                          {n.id}
                        </text>
                        {/* Name Label */}
                        <text
                          x={n.x}
                          y={n.y - 20}
                          textAnchor="middle"
                          fill="#1e293b"
                          fontSize="7.5"
                          fontWeight="bold"
                        >
                          {n.name.split(' ')[0]}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Step info details */}
              <div className="mt-4 space-y-2 text-xs font-semibold text-slate-700">
                <div className="flex justify-between items-center border-b border-slate-100 pb-1.5">
                  <span className="font-extrabold text-teal-900">Step {step + 1}: {currStep.title}</span>
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Trace</span>
                </div>
                <p className="leading-relaxed text-slate-600 bg-white/40 p-2.5 rounded-xl border border-slate-200/50 font-medium">
                  {currStep.desc}
                </p>

                {/* Distances vector */}
                <div className="mt-3">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Distance Vector Table</span>
                  <div className="grid grid-cols-6 gap-1 font-mono text-[10px] text-center mt-1 bg-slate-950 text-slate-200 p-2 rounded-xl">
                    {Object.entries(currStep.distances).map(([node, dist]) => (
                      <div key={node}>
                        <div className="text-slate-500 font-bold">{node}</div>
                        <div className="font-black text-emerald-400">{dist}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Stepper buttons */}
            <div className="flex justify-between items-center gap-2 mt-6 pt-4 border-t border-slate-200/30">
              <button
                onClick={handleReset}
                className="p-2.5 bg-white/70 hover:bg-white text-slate-600 border border-slate-200 rounded-xl shadow-sm transition-all transform active:scale-95 cursor-pointer text-xs flex items-center gap-1 font-bold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
              
              <button
                onClick={handleNext}
                disabled={step === steps.length - 1}
                className="px-4 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl shadow-md transition-all transform active:scale-95 cursor-pointer text-xs flex items-center gap-1 font-bold"
              >
                Next Step
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
