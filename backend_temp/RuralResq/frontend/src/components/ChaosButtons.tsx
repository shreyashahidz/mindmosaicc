import { useState } from 'react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Zap, Ban, Users, BedDouble, Pill, Skull, RotateCcw } from 'lucide-react'

const BUTTONS = [
  { name: 'mass_emergency', label: 'Mass Emergency', icon: Zap },
  { name: 'block_road', label: 'Block Road', icon: Ban },
  { name: 'occupy_all_ambulances', label: 'Occupy Ambulances', icon: Users },
  { name: 'fill_hospital', label: 'Fill Hospitals', icon: BedDouble },
  { name: 'deplete_medicine', label: 'Deplete Medicine', icon: Pill },
]

export function ChaosButtons() {
  const [busy, setBusy] = useState<string | null>(null)

  async function run(name: string) {
    setBusy(name)
    try {
      await api.runScenario(name)
    } catch {
      /* surfaced via toast from WS events already */
    } finally {
      setBusy(null)
    }
  }

  async function resetDemo() {
    setBusy('reset')
    try {
      await api.resetDemo()
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {BUTTONS.map(({ name, label, icon: Icon }) => (
        <Button key={name} size="sm" variant="outline" disabled={busy !== null} onClick={() => run(name)}>
          <Icon size={13} /> {label}
        </Button>
      ))}
      <Button size="sm" variant="danger" disabled={busy !== null} onClick={() => run('disaster_mode')}>
        <Skull size={13} /> Disaster Mode
      </Button>
      <Button size="sm" variant="secondary" disabled={busy !== null} onClick={resetDemo}>
        <RotateCcw size={13} /> Reset Simulation
      </Button>
    </div>
  )
}
