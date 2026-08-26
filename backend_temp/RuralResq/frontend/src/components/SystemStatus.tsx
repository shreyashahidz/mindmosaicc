import { useAppStore } from '@/store/useAppStore'

function Dot({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-[var(--color-text-dim)]">
      <span className={`inline-block h-2 w-2 rounded-full ${ok ? 'bg-[var(--color-low)]' : 'bg-[var(--color-critical)]'}`} />
      {label}
    </span>
  )
}

export function SystemStatus() {
  const backendConnected = useAppStore((s) => s.backendConnected)
  const wsConnected = useAppStore((s) => s.wsConnected)
  const simulationRunning = useAppStore((s) => s.stats?.simulation_running ?? false)

  return (
    <div className="flex items-center gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5">
      <Dot ok={backendConnected} label="Backend" />
      <Dot ok={wsConnected} label="WebSocket" />
      <Dot ok={simulationRunning} label="Simulation" />
    </div>
  )
}
