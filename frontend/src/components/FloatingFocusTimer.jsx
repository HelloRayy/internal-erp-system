import { useEffect, useState } from 'react'
import { formatDuration, formatMoney } from '../lib/format'

export default function FloatingFocusTimer({ session, onOpenCheckpoint, onFinish, finishing }) {
  const [minimized, setMinimized] = useState(false)
  const [elapsedOffset, setElapsedOffset] = useState(0)

  useEffect(() => {
    setElapsedOffset(0)
    if (!session) return undefined
    const id = setInterval(() => {
      setElapsedOffset((n) => n + 1)
    }, 1000)
    return () => clearInterval(id)
  }, [session?.id, session?.active_seconds])

  if (!session) return null

  const totalSec = (session.active_seconds || 0) + elapsedOffset
  const liveEarned = (totalSec / 3600) * (session.hourly_rate_snapshot || 0)

  if (minimized) {
    return (
      <div className="fixed right-5 bottom-5 z-40 flex items-center gap-2.5 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-3.5 py-2.5 shadow-[0_12px_32px_rgba(23,23,23,0.08)]">
        <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--taste-green)]" />
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="text-left"
        >
          <span className="text-[12px] font-semibold text-[var(--taste-ink)] tabular-nums">
            {formatDuration(totalSec)}
          </span>
          <span className="ml-2 text-[11px] font-medium text-[var(--taste-ink-soft)]">
            {session.project_code}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onFinish(session)}
          disabled={finishing}
          className="rounded-[8px] bg-[var(--taste-ink)] px-2.5 py-1 text-[11px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {finishing ? '...' : 'Selesai'}
        </button>
      </div>
    )
  }

  return (
    <aside
      aria-label="Floating Focus Timer"
      className="fixed right-5 bottom-5 z-40 w-[320px] rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-4 shadow-[0_12px_32px_rgba(23,23,23,0.08)]"
    >
      <div className="mb-2.5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onOpenCheckpoint(session.project_id, session.schedule_id)}
          className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--taste-line)] bg-[var(--taste-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:text-[var(--taste-ink)]"
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--taste-green)]" />
          <span>{session.project_code} · Fokus Aktif</span>
        </button>
        <button
          type="button"
          onClick={() => setMinimized(true)}
          title="Minimize"
          className="rounded px-1.5 py-0.5 text-[12px] font-medium text-[var(--taste-ink-muted)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
        >
          &minus;
        </button>
      </div>

      <div className="text-[11px] font-medium tracking-[0.05em] text-[var(--taste-blue)] uppercase">
        {session.schedule_id ? 'Checkpoint Aktif' : 'Sesi Fokus'}
      </div>
      <button
        type="button"
        onClick={() => onOpenCheckpoint(session.project_id, session.schedule_id)}
        className="mt-0.5 block w-full truncate text-left text-[13px] font-semibold text-[var(--taste-ink)] hover:underline"
      >
        {session.schedule_title || session.project_name}
      </button>

      <div className="my-3.5 flex items-baseline justify-between rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-surface)] px-3 py-2.5">
        <div className="text-[26px] leading-none font-semibold tracking-[-0.03em] text-[var(--taste-ink)] tabular-nums">
          {formatDuration(totalSec)}
        </div>
        <div className="text-[12px] font-medium text-[var(--taste-green)] tabular-nums">
          +{formatMoney(liveEarned, session.currency)}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onOpenCheckpoint(session.project_id, session.schedule_id)}
          className="rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-3 py-2 text-[12px] font-medium text-[var(--taste-ink)] transition-colors hover:bg-[var(--taste-surface)]"
        >
          Detail
        </button>
        <button
          type="button"
          onClick={() => onFinish(session)}
          disabled={finishing}
          className="rounded-[8px] bg-[var(--taste-ink)] px-3 py-2 text-[12px] font-medium text-white transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
        >
          {finishing ? 'Menyimpan...' : 'Selesai'}
        </button>
      </div>
    </aside>
  )
}
