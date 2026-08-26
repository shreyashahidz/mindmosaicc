import { useState } from 'react';
import { Gauge, CheckCircle2, ChevronRight, Zap, Database, BarChart2 } from 'lucide-react';

interface BenchmarkResult {
  num_requests: number;
  dijkstra: {
    avg_latency_ms: number;
    p95_latency_ms: number;
    total_time_s: number;
    throughput_rps: number;
    avg_nodes_explored: number;
  };
  a_star: {
    avg_latency_ms: number;
    p95_latency_ms: number;
    total_time_s: number;
    throughput_rps: number;
    avg_nodes_explored: number;
  };
}

export default function Benchmark() {
  const [graphSize, setGraphSize] = useState<number>(10000);
  const [requestCount, setRequestCount] = useState<number>(200);
  const [running, setRunning] = useState<boolean>(false);
  const [result, setResult] = useState<BenchmarkResult | null>(null);

  const startBenchmark = async () => {
    setRunning(true);
    setResult(null);
    try {
      const response = await fetch('http://localhost:8000/api/benchmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          num_nodes: graphSize,
          num_requests: requestCount
        })
      });
      const data = await response.json();
      setResult(data);
    } catch (e) {
      console.error("Benchmark failed:", e);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-teal-700 tracking-wider">Performance Testing & Big-O Analysis</p>
        <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Benchmark Laboratory</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Panel: Configuration controls */}
        <div className="space-y-6">
          <div className="glass-card rounded-[2.5rem] p-6 md:p-8 shadow-sm space-y-6">
            <h3 className="text-lg font-bold text-teal-900 border-b border-teal-100 pb-2 flex items-center gap-1.5">
              <Gauge className="w-5 h-5 text-teal-700" />
              Configure Test
            </h3>

            <div className="space-y-4 text-xs font-semibold text-slate-700">
              <div>
                <label className="block mb-1.5">Graph Scale Size (Vertices)</label>
                <select
                  value={graphSize}
                  onChange={e => setGraphSize(Number(e.target.value))}
                  disabled={running}
                  className="w-full p-2.5 rounded-xl border border-white/50 bg-white/40 text-slate-800 font-medium"
                >
                  <option value="1000">Small Graph (1,000 Nodes)</option>
                  <option value="5000">Medium Graph (5,000 Nodes)</option>
                  <option value="10000">Large Graph (10,000 Nodes)</option>
                  <option value="50000">Full Graph (50,000 Nodes)</option>
                </select>
                <p className="text-[10px] text-slate-400 mt-1 font-medium">Edges scale automatically as V * 4.</p>
              </div>

              <div>
                <label className="block mb-1.5">Concurrent Route Requests</label>
                <input
                  type="number"
                  value={requestCount}
                  onChange={e => setRequestCount(Number(e.target.value))}
                  min="10"
                  max="2000"
                  disabled={running}
                  className="w-full p-2.5 rounded-xl border border-white/50 glass-input text-slate-800 font-medium"
                />
                <p className="text-[10px] text-slate-400 mt-1 font-medium">Number of randomly sampled pathfinding requests to calculate.</p>
              </div>

              <button
                onClick={startBenchmark}
                disabled={running}
                className="w-full py-4 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-2xl shadow-lg transition-all transform active:scale-95 disabled:bg-slate-400 disabled:cursor-not-allowed cursor-pointer text-sm"
              >
                {running ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
                    Running Benchmarks...
                  </span>
                ) : (
                  "Execute Dijkstra vs A* Test"
                )}
              </button>
            </div>
          </div>

          {/* Complexity Cards */}
          <div className="glass-card rounded-[2.5rem] p-6 shadow-sm">
            <h3 className="text-sm font-black text-teal-800 uppercase tracking-wider mb-3">Theoretical Complexity</h3>
            <div className="space-y-3 text-xs text-slate-600 font-medium leading-relaxed">
              <div className="border-l-2 border-teal-500 pl-3">
                <p className="font-bold text-slate-800">Dijkstra Search</p>
                <p className="font-mono text-teal-700 font-bold">O((V + E) log V)</p>
                <p className="text-[10px] mt-0.5 text-slate-400">Explores outward uniformly in all directions. Guaranteed shortest path, but high node traversal count.</p>
              </div>
              <div className="border-l-2 border-emerald-500 pl-3">
                <p className="font-bold text-slate-800">A* (Heuristic Search)</p>
                <p className="font-mono text-emerald-700 font-bold">O((V + E) log V) worst-case</p>
                <p className="text-[10px] mt-0.5 text-slate-400">Uses Euclidean coordinates distance $h(n)$ to direct exploration towards target. Dramatically reduces nodes explored in average-case.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right 2 Panel: Results dashboard */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-card rounded-[2.5rem] p-6 md:p-8 shadow-sm min-h-[420px] flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold text-teal-900 border-b border-teal-100 pb-2 mb-6 flex items-center gap-1.5">
                <BarChart2 className="w-5 h-5 text-teal-700" />
                Benchmark Results Summary
              </h3>

              {result ? (
                <div className="space-y-6">
                  {/* High level latency cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Dijkstra Results */}
                    <div className="p-6 bg-teal-50/50 rounded-3xl border border-teal-100/50 space-y-4">
                      <div className="flex justify-between items-center">
                        <h4 className="font-extrabold text-teal-900">Dijkstra Solver</h4>
                        <span className="text-[10px] font-bold text-slate-400 uppercase">Uniform search</span>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-[10px] text-slate-400 font-bold uppercase">Avg Latency</p>
                          <p className="text-xl font-black text-slate-800">{result.dijkstra.avg_latency_ms.toFixed(3)} ms</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400 font-bold uppercase">P95 Latency</p>
                          <p className="text-xl font-black text-slate-800">{result.dijkstra.p95_latency_ms.toFixed(3)} ms</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400 font-bold uppercase">Throughput</p>
                          <p className="text-xl font-black text-slate-800">{result.dijkstra.throughput_rps.toFixed(0)} RPS</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400 font-bold uppercase">Nodes Visited</p>
                          <p className="text-xl font-black text-slate-800">{result.dijkstra.avg_nodes_explored.toFixed(0)}</p>
                        </div>
                      </div>
                    </div>

                    {/* A* Results */}
                    <div className="p-6 bg-emerald-50/50 rounded-3xl border border-emerald-100/50 space-y-4">
                      <div className="flex justify-between items-center">
                        <h4 className="font-extrabold text-emerald-950">A* Solver</h4>
                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded uppercase font-bold">Fastest</span>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-[10px] text-slate-400 font-bold uppercase">Avg Latency</p>
                          <p className="text-xl font-black text-emerald-800">{result.a_star.avg_latency_ms.toFixed(3)} ms</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400 font-bold uppercase">P95 Latency</p>
                          <p className="text-xl font-black text-emerald-800">{result.a_star.p95_latency_ms.toFixed(3)} ms</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400 font-bold uppercase">Throughput</p>
                          <p className="text-xl font-black text-emerald-800">{result.a_star.throughput_rps.toFixed(0)} RPS</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400 font-bold uppercase">Nodes Visited</p>
                          <p className="text-xl font-black text-emerald-800">{result.a_star.avg_nodes_explored.toFixed(0)}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Relative efficiency explanation */}
                  <div className="p-4 bg-teal-50 border border-teal-100 rounded-2xl text-xs font-semibold text-teal-900 leading-relaxed">
                    <div className="flex items-start gap-2">
                      <Zap className="w-4 h-4 text-teal-700 flex-shrink-0 mt-0.5" />
                      <p>
                        A* search is <span className="font-black text-emerald-700">{(result.dijkstra.avg_latency_ms / result.a_star.avg_latency_ms).toFixed(1)}x faster</span> than Dijkstra and explores <span className="font-black text-emerald-700">{(result.dijkstra.avg_nodes_explored / result.a_star.avg_nodes_explored).toFixed(1)}x fewer nodes</span> on average due to coordinates-based goal guiding. Both algorithms use identical Min-Heap priority queues in memory.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-24 space-y-4">
                  <Database className="w-16 h-16 text-slate-400 mx-auto" />
                  <p className="text-slate-500 italic text-sm">Configure parameters and run the benchmark. Tests execute on an isolated copy of the graph to avoid disrupting the live control center simulation.</p>
                </div>
              )}
            </div>

            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider text-center mt-6">
              Benchmark metrics are calculated directly from memory performance.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
