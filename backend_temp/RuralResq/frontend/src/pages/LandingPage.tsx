import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ScrollExpandMedia from '@/components/ui/scroll-expansion-hero'
import { API_BASE } from '@/lib/utils'
import { Heart, ChevronRight } from 'lucide-react'

interface GraphSummary {
  nodes: number
  villages: number
  hospitals: number
  ambulances: number
  edges: number
  decisions_logged: number
}

export default function LandingPage() {
  const [summary, setSummary] = useState<GraphSummary | null>(null)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    let cancelled = false
    function poll() {
      fetch(`${API_BASE}/api/graph/summary`)
        .then((r) => r.json())
        .then((d) => {
          if (!cancelled) {
            setSummary(d)
            setConnected(true)
          }
        })
        .catch(() => {
          if (!cancelled) setConnected(false)
        })
    }
    poll()
    const id = setInterval(poll, 4000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [])

  return (
    <div className="min-h-screen text-slate-800">
      <ScrollExpandMedia
        mediaType="video"
        mediaSrc="/ambulance-road.mp4"
        bgImageSrc="/hero-bg.svg"
        title="RuralResQ Dispatch Engine"
        textBlend={false}
      >
        <div className="relative z-20 mx-auto mt-16 max-w-5xl bg-transparent px-6 py-12 text-slate-800">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-2xl border border-teal-700/20 bg-teal-700/10 p-3 text-teal-700">
              <Heart className="h-8 w-8 stroke-[2.5] text-teal-700" />
            </div>
            <div>
              <h2 className="text-3xl font-extrabold tracking-tight text-teal-800">System Initialization</h2>
              <p className="mt-0.5 text-sm font-semibold uppercase tracking-wider text-teal-600">
                Rural Healthcare Routing Engine
              </p>
            </div>
          </div>

          <p className="text-lg font-semibold leading-relaxed text-slate-800">
            RuralResQ does not find the shortest route. It finds the fastest{' '}
            <span className="text-teal-700">FEASIBLE</span> medical response — a real Dijkstra/A* dispatch engine for
            rural doctor, ambulance, and medicine routing.
          </p>
          <p className="mt-4 leading-relaxed font-semibold text-slate-600">
            Our engine evaluates multi-layered feasibility: medical specialists, bed capacity, dynamic road
            blockages, travel speeds, hospital congestion, and SLA risk. It does not select the shortest physical
            path — it determines the fastest feasible medical response.
          </p>

          {summary && (
            <div className="my-8 grid grid-cols-2 gap-4 md:grid-cols-5">
              <Stat label="Nodes" value={summary.nodes} />
              <Stat label="Road Edges" value={summary.edges} />
              <Stat label="Hospitals" value={summary.hospitals} />
              <Stat label="Ambulances" value={summary.ambulances} />
              <Stat label="Villages" value={summary.villages} wide />
            </div>
          )}

          <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Link
              to="/login"
              className="flex w-full transform items-center justify-center gap-2 rounded-2xl bg-teal-800 px-8 py-4 text-sm font-bold text-white shadow-xl shadow-teal-800/30 transition-all hover:bg-teal-900 active:scale-95 sm:w-auto"
            >
              Enter Control Center
              <ChevronRight className="h-5 w-5 text-teal-200" />
            </Link>
            <Link
              to="/benchmark"
              className="flex w-full transform items-center justify-center gap-2 rounded-2xl border border-teal-700/20 bg-teal-700/10 px-8 py-4 text-sm font-bold text-teal-900 shadow-md transition-all hover:bg-teal-700/15 active:scale-95 sm:w-auto"
            >
              Run Benchmark Lab
            </Link>
            <Link
              to="/how-it-works"
              className="flex w-full transform items-center justify-center rounded-2xl border border-teal-700/10 bg-teal-700/5 px-8 py-4 text-sm font-bold text-teal-900 transition-all hover:bg-teal-700/10 active:scale-95 sm:w-auto"
            >
              How It Works
            </Link>
          </div>

          <div className="mt-8 flex items-center justify-center gap-1.5 text-xs font-bold text-teal-700">
            <span className={`h-2 w-2 rounded-full ${connected ? 'animate-ping bg-green-500' : 'bg-red-500'}`} />
            {connected ? 'LIVE ENGINE SYNC ACTIVE' : 'CONNECTING TO BACKEND…'}
          </div>
        </div>
      </ScrollExpandMedia>
    </div>
  )
}

function Stat({ label, value, wide }: { label: string; value: number; wide?: boolean }) {
  return (
    <div className={`rounded-2xl border border-white/40 bg-white/55 p-4 text-center shadow-sm backdrop-blur-md ${wide ? 'col-span-2 md:col-span-1' : ''}`}>
      <p className="text-xs font-bold uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-black text-teal-700">{value.toLocaleString()}</p>
    </div>
  )
}
