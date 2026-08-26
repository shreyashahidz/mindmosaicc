import ScrollExpandMedia from '@/components/ui/scroll-expansion-hero';
import { useStore } from '@/store/useStore';
import { Heart, Activity, ShieldCheck, MapPin, Truck, ChevronRight } from 'lucide-react';

export default function Landing() {
  const { setActivePage, graphData, ambulances, hospitals, isConnected } = useStore();

  // Compute live dataset stats from graphData
  const nodeCount = graphData?.nodes.length || 50000;
  const edgeCount = graphData?.edges.length || 200000;
  const hospitalCount = Object.keys(hospitals).length || 20;
  const ambulanceCount = Object.keys(ambulances).length || 15;
  const villageCount = graphData?.nodes.filter(n => n[3] === 2).length || 150;

  return (
    <div className="min-h-screen text-slate-800">
      <ScrollExpandMedia
        mediaType="video"
        mediaSrc="/ambulance-road.mp4"
        bgImageSrc="/rural-village.jpg"
        title="RuralResQ Dispatch Engine"
        textBlend={false}
      >
        <div className="max-w-5xl mx-auto px-6 py-12 relative z-20 text-slate-800 mt-16 bg-transparent">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 bg-teal-700/10 rounded-2xl text-teal-700 border border-teal-700/20">
              <Heart className="w-8 h-8 text-teal-700 stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-3xl font-extrabold text-teal-800 tracking-tight">System Initialization</h2>
              <p className="text-sm font-semibold text-teal-600 tracking-wider uppercase mt-0.5">Rural Healthcare Routing Engine</p>
            </div>
          </div>

          <p className="text-lg text-slate-800 leading-relaxed font-semibold">
            RuralResQ is an active, real-time emergency healthcare dispatch network. In rural environments, choosing the closest hospital or route is often fatal due to specialist unavailability, bed deficits, or medicine outages. 
          </p>
          <p className="text-slate-600 mt-4 leading-relaxed font-semibold">
            Our engine evaluates multi-layered feasibility constraints: medical specialists, bed capacities, dynamic road blockages, travel speeds, hospital congestion waiting times, and SLA penalties. It does not select the shortest physical path; it determines the **fastest feasible medical response**.
          </p>

          {/* Real-time Dataset Stats */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 my-8">
            <div className="p-4 bg-white/55 border border-white/40 backdrop-blur-md rounded-2xl text-center shadow-sm">
              <p className="text-xs text-slate-500 font-bold uppercase">Nodes</p>
              <p className="text-2xl font-black text-teal-700 mt-1">{nodeCount.toLocaleString()}</p>
            </div>
            <div className="p-4 bg-white/55 border border-white/40 backdrop-blur-md rounded-2xl text-center shadow-sm">
              <p className="text-xs text-slate-500 font-bold uppercase">Weighted Edges</p>
              <p className="text-2xl font-black text-teal-700 mt-1">{edgeCount.toLocaleString()}</p>
            </div>
            <div className="p-4 bg-white/55 border border-white/40 backdrop-blur-md rounded-2xl text-center shadow-sm">
              <p className="text-xs text-slate-500 font-bold uppercase">Hospitals</p>
              <p className="text-2xl font-black text-teal-700 mt-1">{hospitalCount}</p>
            </div>
            <div className="p-4 bg-white/55 border border-white/40 backdrop-blur-md rounded-2xl text-center shadow-sm">
              <p className="text-xs text-slate-500 font-bold uppercase">Ambulances</p>
              <p className="text-2xl font-black text-teal-700 mt-1">{ambulanceCount}</p>
            </div>
            <div className="p-4 bg-white/55 border border-white/40 backdrop-blur-md rounded-2xl text-center shadow-sm col-span-2 md:col-span-1">
              <p className="text-xs text-slate-500 font-bold uppercase">Villages</p>
              <p className="text-2xl font-black text-teal-700 mt-1">{villageCount}</p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center mt-8">
            <button
              onClick={() => setActivePage('control-center')}
              className="w-full sm:w-auto px-8 py-4 bg-teal-800 hover:bg-teal-900 text-white font-bold rounded-2xl flex items-center justify-center gap-2 shadow-xl shadow-teal-800/30 transition-all transform active:scale-95 cursor-pointer text-sm"
            >
              Enter Control Center
              <ChevronRight className="w-5 h-5 text-teal-200" />
            </button>
            
            <button
              onClick={() => setActivePage('benchmark')}
              className="w-full sm:w-auto px-8 py-4 bg-teal-700/10 hover:bg-teal-700/15 text-teal-900 border border-teal-700/20 font-bold rounded-2xl flex items-center justify-center gap-2 shadow-md transition-all transform active:scale-95 cursor-pointer text-sm"
            >
              Run Benchmark Lab
            </button>

            <button
              onClick={() => setActivePage('how-it-works')}
              className="w-full sm:w-auto px-8 py-4 bg-teal-700/5 hover:bg-teal-700/10 text-teal-900 border border-teal-700/10 font-bold rounded-2xl transition-all transform active:scale-95 cursor-pointer text-sm"
            >
              How It Works
            </button>
          </div>

          <div className="flex items-center gap-1.5 justify-center mt-8 text-xs font-bold text-teal-700">
            <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 animate-ping' : 'bg-red-500'}`}></span>
            {isConnected ? 'LIVE ENGINE SYNC ACTIVE' : 'OFFLINE MODE (START BACKEND SERVER)'}
          </div>
        </div>
      </ScrollExpandMedia>
    </div>
  );
}
