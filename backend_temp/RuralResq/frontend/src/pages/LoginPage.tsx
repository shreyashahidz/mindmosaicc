import { useNavigate } from 'react-router-dom'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Stethoscope, Siren, Building2, ShieldCheck } from 'lucide-react'

const ROLES = [
  { id: 'dispatcher', label: 'Dispatcher', icon: Siren, description: 'Create emergencies, monitor the live dispatch queue.' },
  { id: 'doctor', label: 'Doctor', icon: Stethoscope, description: 'View incoming patients and hospital status.' },
  { id: 'hospital_admin', label: 'Hospital Admin', icon: Building2, description: 'Monitor beds, specialists, and medicine stock.' },
  { id: 'system_admin', label: 'System Admin', icon: ShieldCheck, description: 'Full access — configuration, benchmarks, edge cases.' },
]

/** Simple role-select screen -- the playbook explicitly keeps auth this
 * simple (no real backend auth, no database, no OAuth). The choice is
 * stored client-side only and used purely to label the session. */
export default function LoginPage() {
  const navigate = useNavigate()

  function selectRole(roleId: string) {
    localStorage.setItem('ruralresq_role', roleId)
    navigate('/control')
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] p-6">
      <Card className="w-full max-w-2xl">
        <CardHeader title="Sign in to RuralResQ" subtitle="Select your role to enter the Control Center" />
        <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ROLES.map(({ id, label, icon: Icon, description }) => (
            <button
              key={id}
              onClick={() => selectRole(id)}
              className="flex flex-col items-start gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4 text-left hover:border-[var(--color-primary)]"
            >
              <Icon size={20} className="text-[var(--color-primary)]" />
              <span className="text-sm font-semibold text-[var(--color-text)]">{label}</span>
              <span className="text-xs text-[var(--color-text-dim)]">{description}</span>
            </button>
          ))}
        </CardBody>
      </Card>
      <div className="fixed bottom-4 text-xs text-[var(--color-text-dim)]">
        <Button variant="ghost" size="sm" onClick={() => navigate('/control')}>
          Skip — enter as guest
        </Button>
      </div>
    </div>
  )
}
