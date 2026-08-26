import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { Settings, Info, Sliders, Database, Heart, AlertCircle, RefreshCw } from 'lucide-react';

export default function About() {
  const { updateSettings, resetSimulation, graphData, isConnected } = useStore();

  const [activeTab, setActiveTab] = useState<'settings' | 'about'>('settings');

  // Local settings states
  const [nodes, setNodes] = useState<number>(50000);
  const [edges, setEdges] = useState<number>(200000);
  const [speed, setSpeed] = useState<number>(1.0);
  const [status, setStatus] = useState<string>('');

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('Updating network graph dimensions on backend...');
    try {
      await updateSettings({
        num_nodes: nodes,
        num_edges: edges,
        simulation_speed: speed
      });
      setStatus('Settings applied! If graph scale changed, the backend regenerated a new random dataset.');
      setTimeout(() => setStatus(''), 3000);
    } catch (e) {
      console.error(e);
      setStatus('Failed to update settings.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <p className="text-sm font-semibold text-teal-700 tracking-wider">Configure & Review</p>
          <h1 className="text-3xl font-bold text-slate-800 tracking-tight">System Settings & Submission</h1>
        </div>
        <div className="flex bg-white/40 border border-white/50 p-1 rounded-2xl shadow-sm">
          <button
            onClick={() => setActiveTab('settings')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-teal-700 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            Simulation Settings
          </button>
          <button
            onClick={() => setActiveTab('about')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
              activeTab === 'about'
                ? 'bg-teal-700 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            About & Submission
          </button>
        </div>
      </div>

      {activeTab === 'settings' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Settings panel */}
          <div className="lg:col-span-2 glass-card rounded-[2.5rem] p-6 md:p-8 shadow-sm space-y-6">
            <h3 className="text-xl font-bold text-teal-900 border-b border-teal-100 pb-2 flex items-center gap-1.5">
              <Sliders className="w-5 h-5 text-teal-700" />
              Environment Parameters
            </h3>

            <form onSubmit={handleSaveSettings} className="space-y-5 text-xs font-semibold text-slate-700">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block mb-1.5">Scale Size (Vertices/Nodes)</label>
                  <select
                    value={nodes}
                    onChange={e => {
                      const v = Number(e.target.value);
                      setNodes(v);
                      setEdges(v * 4);
                    }}
                    className="w-full p-3 rounded-xl border border-white/50 bg-white/40 text-slate-800 font-medium"
                  >
                    <option value="1000">1,000 (Small/Testing)</option>
                    <option value="5000">5,000 (Medium)</option>
                    <option value="10000">10,000 (Large)</option>
                    <option value="50000">50,000 (Full/Default)</option>
                  </select>
                </div>

                <div>
                  <label className="block mb-1.5">Road Density (Edges)</label>
                  <input
                    type="number"
                    value={edges}
                    disabled
                    className="w-full p-3 rounded-xl border border-white/50 bg-slate-100 text-slate-500 font-medium cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1.5">Simulation Speed Multiplier ({speed}x)</label>
                <input
                  type="range"
                  min="0.5"
                  max="5.0"
                  step="0.5"
                  value={speed}
                  onChange={e => setSpeed(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
                <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-bold">
                  <span>0.5x (Real-time Slow)</span>
                  <span>1.0x (Normal)</span>
                  <span>5.0x (Hyper Speed)</span>
                </div>
              </div>

              <div className="flex gap-3 pt-4 border-t border-slate-200/30">
                <button
                  type="submit"
                  className="px-6 py-3 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl shadow-lg transition-colors cursor-pointer text-xs"
                >
                  Save and Regenerate Dataset
                </button>
                <button
                  type="button"
                  onClick={() => resetSimulation()}
                  className="px-6 py-3 bg-white hover:bg-slate-50 text-rose-800 border border-rose-200 font-bold rounded-xl shadow-sm transition-colors cursor-pointer text-xs flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Full Hard Reset
                </button>
              </div>

              {status && (
                <div className="p-3 bg-teal-700/10 text-teal-900 rounded-xl border border-teal-700/10 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-teal-700 mt-0.5 flex-shrink-0" />
                  <p className="text-[11px] font-medium leading-relaxed">{status}</p>
                </div>
              )}
            </form>
          </div>

          {/* Dataset source info */}
          <div className="glass-card rounded-[2.5rem] p-6 shadow-sm flex flex-col justify-between min-h-[300px]">
            <div>
              <h3 className="text-sm font-black text-teal-800 uppercase tracking-wider mb-3">Proof of Dynamic Dataset</h3>
              <div className="space-y-4 text-xs text-slate-600 font-medium leading-relaxed">
                <p>
                  RuralResQ generates its networks deterministically using mathematical parameters. By changing the nodes setting, the backend compiles a new spatial layout in memory.
                </p>
                <div className="p-4 bg-teal-50/50 rounded-2xl border border-teal-100/50 space-y-2 font-mono text-[10px]">
                  <p className="font-bold text-slate-800">Current Graph State:</p>
                  <p>Nodes: {graphData?.nodes.length.toLocaleString() ?? '50,000'}</p>
                  <p>Edges: {graphData?.edges.length.toLocaleString() ?? '200,000'}</p>
                  <p>Simulation Engine: {isConnected ? 'Active/Connected' : 'Offline'}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-card rounded-[2.5rem] p-8 md:p-12 shadow-sm space-y-8 max-w-4xl mx-auto">
          <div className="flex items-center gap-3">
            <Heart className="w-10 h-10 text-rose-600 animate-pulse stroke-[2.5]" />
            <div>
              <h2 className="text-3xl font-extrabold text-teal-900 tracking-tight">RuralResQ Submission Portal</h2>
              <p className="text-xs font-semibold text-teal-600 tracking-wider uppercase mt-0.5">Judging Criteria & Tech Stack Review</p>
            </div>
          </div>

          <div className="space-y-6 text-sm text-slate-700 leading-relaxed font-medium">
            <div>
              <h4 className="font-black text-slate-800 uppercase text-xs tracking-wider mb-2">Project Summary</h4>
              <p className="text-slate-600">
                RuralResQ is a fully integrated real-time dispatch and routing engine designed to optimize emergency responses in rural areas. By layering medical requirements (beds, specialist availability, medicine stocks) onto graph structures, it solves the resource-constrained routing problem dynamically.
              </p>
            </div>

            <div>
              <h4 className="font-black text-slate-800 uppercase text-xs tracking-wider mb-2">Algorithmic Correctness (40%)</h4>
              <p className="text-slate-600">
                Uses custom min-heaps for queue management and custom Dijkstra/A* for shortest-path calculations. It runs on a real, reactive backend (FastAPI) and communicates state changes in real-time over WebSockets.
              </p>
            </div>

            <div>
              <h4 className="font-black text-slate-800 uppercase text-xs tracking-wider mb-2">Tech Stack Details</h4>
              <ul className="list-disc pl-5 mt-2 space-y-1 text-slate-600">
                <li><strong className="text-slate-800">Frontend:</strong> React, Vite, TypeScript, Tailwind CSS, Zustand, Framer Motion, Lucide</li>
                <li><strong className="text-slate-800">Graph Visualization:</strong> Canvas HTML5 API for high-performance 50,000 node culling</li>
                <li><strong className="text-slate-800">Backend:</strong> Python, FastAPI, WebSockets</li>
                <li><strong className="text-slate-800">Algorithms:</strong> Dijkstra & A* pathfinders, Min-Heap queues</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
