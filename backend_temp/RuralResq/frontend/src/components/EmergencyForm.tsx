import { useState } from 'react'
import { useAppStore } from '@/store/useAppStore'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { MEDICINES, SPECIALTIES } from '@/lib/types'

const EMERGENCY_TYPES = ['cardiac_arrest', 'trauma', 'stroke', 'respiratory_failure', 'snakebite', 'accident', 'childbirth']

export function EmergencyForm({ onDone }: { onDone: () => void }) {
  const nodes = useAppStore((s) => s.nodes)
  const villages = nodes.filter((n) => n.kind === 'village')

  const [patientName, setPatientName] = useState('')
  const [villageId, setVillageId] = useState<number | ''>(villages[0]?.id ?? '')
  const [emergencyType, setEmergencyType] = useState(EMERGENCY_TYPES[0])
  const [urgency, setUrgency] = useState('CRITICAL')
  const [specialist, setSpecialist] = useState<string>('')
  const [medicine, setMedicine] = useState<string>('')
  const [slaSeconds, setSlaSeconds] = useState(1800)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (villageId === '') return
    setSubmitting(true)
    setError(null)
    try {
      await api.createEmergency({
        patient_name: patientName || 'Unnamed Patient',
        village_node_id: Number(villageId),
        emergency_type: emergencyType,
        urgency,
        required_specialist: specialist || null,
        required_medicine: medicine || null,
        sla_seconds: slaSeconds,
      })
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create emergency')
    } finally {
      setSubmitting(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none'
  const labelClass = 'mb-1 block text-xs font-medium text-[var(--color-text-dim)]'

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className={labelClass}>Patient name</label>
        <input className={inputClass} value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="Ravi Kumar" />
      </div>

      <div>
        <label className={labelClass}>Village</label>
        <select className={inputClass} value={villageId} onChange={(e) => setVillageId(Number(e.target.value))}>
          {villages.map((v) => (
            <option key={v.id} value={v.id}>
              Village #{v.id} ({v.lat.toFixed(3)}, {v.lon.toFixed(3)})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Emergency type</label>
          <select className={inputClass} value={emergencyType} onChange={(e) => setEmergencyType(e.target.value)}>
            {EMERGENCY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Urgency</label>
          <select className={inputClass} value={urgency} onChange={(e) => setUrgency(e.target.value)}>
            {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Required specialist</label>
          <select className={inputClass} value={specialist} onChange={(e) => setSpecialist(e.target.value)}>
            <option value="">None</option>
            {SPECIALTIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Required medicine</label>
          <select className={inputClass} value={medicine} onChange={(e) => setMedicine(e.target.value)}>
            <option value="">None</option>
            {MEDICINES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className={labelClass}>SLA (seconds): {slaSeconds}</label>
        <input
          type="range"
          min={300}
          max={5400}
          step={60}
          value={slaSeconds}
          onChange={(e) => setSlaSeconds(Number(e.target.value))}
          className="w-full accent-[var(--color-primary)]"
        />
      </div>

      {error && <p className="text-xs text-[var(--color-critical)]">{error}</p>}

      <Button type="submit" disabled={submitting} className="w-full">
        {submitting ? 'Dispatching…' : 'Create Emergency'}
      </Button>
    </form>
  )
}
