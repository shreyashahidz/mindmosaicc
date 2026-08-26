import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppStore } from '@/store/useAppStore'
import { LeafletMap } from '@/components/LeafletMap'
import { EmergencyForm } from '@/components/EmergencyForm'
import { QueuePanel } from '@/components/QueuePanel'
import { HospitalPanel } from '@/components/HospitalPanel'
import { AmbulancePanel } from '@/components/AmbulancePanel'
import { NotificationToasts } from '@/components/NotificationToasts'
import { SystemStatus } from '@/components/SystemStatus'
import { ChaosButtons } from '@/components/ChaosButtons'
import { WhyThisHospitalCard } from '@/components/WhyThisHospitalCard'
import { InspectPanel } from '@/components/InspectPanel'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Plus, BookOpen, FlaskConical, Gauge, Settings as SettingsIcon } from 'lucide-react'

export default function ControlCenter() {
  const stats = useAppStore((s) => s.stats)
  const setInspected = useAppStore((s) => s.setInspected)
  const [formOpen, setFormOpen] = useState(false)

  return (
    <div className="flex h-screen flex-col bg-[var(--color-bg)] p-4">
      <NotificationToasts />
      <InspectPanel />

      <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-bold text-[var(--color-text)]">RuralResQ Control Center</h1>
          <SystemStatus />
        </div>
        <nav className="flex items-center gap-2">
          <Link to="/decisions">
            <Button size="sm" variant="outline">
              <BookOpen size={13} /> Decision Log
            </Button>
          </Link>
          <Link to="/edge-cases">
            <Button size="sm" variant="outline">
              <FlaskConical size={13} /> Edge Case Lab
            </Button>
          </Link>
          <Link to="/benchmark">
            <Button size="sm" variant="outline">
              <Gauge size={13} /> Benchmark Lab
            </Button>
          </Link>
          <Link to="/settings">
            <Button size="sm" variant="outline">
              <SettingsIcon size={13} /> Settings
            </Button>
          </Link>
          <Button size="sm" onClick={() => setFormOpen(true)}>
            <Plus size={14} /> New Emergency
          </Button>
        </nav>
      </header>

      <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
        <ChaosButtons />
        {stats && (
          <div className="hidden shrink-0 items-center gap-4 text-xs text-[var(--color-text-dim)] lg:flex">
            <span>{stats.nodes} nodes</span>
            <span>{stats.hospitals} hospitals</span>
            <span>{stats.ambulances} ambulances</span>
            <span>{stats.queue_length} queued</span>
            <span>{stats.blocked_edges} roads blocked</span>
          </div>
        )}
      </div>

      <div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[1fr_360px]">
        <div className="min-h-0 min-w-0">
          <LeafletMap onSelect={(type, id) => setInspected({ type, id })} />
        </div>
        <div className="flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto pr-1">
          <WhyThisHospitalCard />
          <QueuePanel />
          <HospitalPanel onSelect={(id) => setInspected({ type: 'hospital', id: String(id) })} />
          <AmbulancePanel onSelect={(id) => setInspected({ type: 'ambulance', id: String(id) })} />
        </div>
      </div>

      <Modal open={formOpen} onOpenChange={setFormOpen} title="Create Emergency">
        <EmergencyForm onDone={() => setFormOpen(false)} />
      </Modal>
    </div>
  )
}
