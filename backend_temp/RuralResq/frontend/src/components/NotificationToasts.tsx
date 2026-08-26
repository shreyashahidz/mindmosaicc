import { useEffect } from 'react'
import { useAppStore } from '@/store/useAppStore'
import { X } from 'lucide-react'

const TONE_BORDER: Record<string, string> = {
  critical: 'border-l-[var(--color-critical)]',
  warning: 'border-l-[var(--color-high)]',
  success: 'border-l-[var(--color-low)]',
  info: 'border-l-[var(--color-primary)]',
}

const AUTO_DISMISS_MS = 8000

export function NotificationToasts() {
  const notifications = useAppStore((s) => s.notifications)
  const dismiss = useAppStore((s) => s.dismissNotification)

  useEffect(() => {
    const timers = notifications.map((n) => window.setTimeout(() => dismiss(n.id), AUTO_DISMISS_MS))
    return () => timers.forEach(window.clearTimeout)
  }, [notifications, dismiss])

  return (
    <div className="pointer-events-none fixed right-4 top-4 z-50 flex w-80 flex-col gap-2">
      {notifications.slice(0, 6).map((n) => (
        <div
          key={n.id}
          className={`pointer-events-auto rounded-lg border-l-4 bg-[var(--color-surface)] p-3 shadow-lg ${TONE_BORDER[n.type] ?? 'border-l-[var(--color-border)]'}`}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold text-[var(--color-text)]">{n.title}</p>
            <button onClick={() => dismiss(n.id)} className="text-[var(--color-text-dim)] hover:text-[var(--color-text)]">
              <X size={14} />
            </button>
          </div>
          <p className="mt-0.5 text-xs text-[var(--color-text-dim)]">{n.message}</p>
        </div>
      ))}
    </div>
  )
}
