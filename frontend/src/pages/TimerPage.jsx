import { useEffect, useState } from 'react'
import {
  clockIn,
  clockOut,
  getActiveSession,
  listSchedules,
} from '../api'
import { formatDuration, formatMoney } from '../lib/format'

const TAG_STYLES = {
  feature: 'bg-[#dbeafe] text-[#1d4ed8]',
  bugfix: 'bg-[#fee2e2] text-[#b91c1c]',
  refactor: 'bg-[#ffedd5] text-[#c2410c]',
  docs: 'bg-[#f3f4f6] text-[#374151]',
  ops: 'bg-[#ede9fe] text-[#5b21b6]',
  design: 'bg-[#dcfce7] text-[#166534]',
}

export default function TimerPage({ searchQuery = '' }) {
  const [activeSession, setActiveSession] = useState(null)
  const [schedules, setSchedules] = useState([])
  const [nowMs, setNowMs] = useState(Date.now())
  const [closingNote, setClosingNote] = useState('')
  const [markDone, setMarkDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load(showSpinner = true) {
    if (showSpinner) setLoading(true)
    setError('')
    try {
      const [sessData, schData] = await Promise.all([
        getActiveSession(),
        listSchedules(),
      ])
      setActiveSession(sessData.active ? sessData.session : null)
      setSchedules(schData.schedules || [])
      setNowMs(Date.now())
    } catch (err) {
      setError(err.message)
    } finally {
      if (showSpinner) setLoading(false)
    }
  }

  useEffect(() => {
    load(true)
  }, [])

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000)
    const q = searchQuery.trim().toLowerCase()
  const visibleSchedules = q
    ? schedules.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          (s.project_code || '').toLowerCase().includes(q) ||
          (s.tag || '').toLowerCase().includes(q),
      )
    : schedules

  return () => clearInterval(tick)
  }, [])

  useEffect(() => {
    const poll = setInterval(() => load(false), 10000)
    const q = searchQuery.trim().toLowerCase()
  const visibleSchedules = q
    ? schedules.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          (s.project_code || '').toLowerCase().includes(q) ||
          (s.tag || '').toLowerCase().includes(q),
      )
    : schedules

  return () => clearInterval(poll)
  }, [])

  async function handleClockIn(item) {
    setError('')
    setBusy(true)
    try {
      await clockIn({
        project_id: item.project_id,
        schedule_id: item.id,
        standup_note: item.standup_note || '',
      })
      await load(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleClockOut(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await clockOut({
        closing_note: closingNote,
        mark_schedule_done: markDone,
      })
      setClosingNote('')
      setMarkDone(false)
      await load(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const liveSeconds = activeSession
    ? Math.max(0, Math.floor((nowMs - new Date(activeSession.started_at).getTime()) / 1000))
    : 0
  const liveEarned = activeSession
    ? (liveSeconds / 3600) * Number(activeSession.hourly_rate_snapshot || 0)
    : 0
  const liveIdleSeconds = activeSession
    ? Math.max(0, Math.floor((nowMs - new Date(activeSession.last_activity_at).getTime()) / 1000))
    : 0

  const q = searchQuery.trim().toLowerCase()
  const visibleSchedules = q
    ? schedules.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          (s.project_code || '').toLowerCase().includes(q) ||
          (s.tag || '').toLowerCase().includes(q),
      )
    : schedules

  return (
    <section className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--taste-ink)]">
            Timer
          </h1>
          <p className="mt-1 text-[13px] text-[var(--taste-ink-soft)]">
            Fokus shift aktif dan mulai cepat dari tugas hari ini.
          </p>
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={loading}
          className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-1.5 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)] disabled:opacity-50"
        >
          {loading ? 'Memuat...' : 'Refresh'}
        </button>
      </div>

      {error && <p role="alert" className="text-[13px] text-[#b91c1c]">{error}</p>}

      <div className="overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  activeSession ? 'bg-[var(--taste-green)]' : 'bg-[#d4d4d4]'
                }`}
                aria-hidden="true"
              />
              <span className="text-[13px] font-semibold text-[var(--taste-ink)]">
                {activeSession
                  ? `${activeSession.project_code} · ${activeSession.project_name}`
                  : 'Tidak ada shift aktif'}
              </span>
            </div>
            <p className="text-[12px] text-[var(--taste-ink-soft)] tabular-nums">
              {activeSession
                ? `${formatMoney(liveEarned, activeSession.currency)} · +${formatMoney(activeSession.typing_bonus || 0, activeSession.currency)} bonus ketikan`
                : 'Pilih salah satu tugas di bawah untuk mulai Clock-in.'}
            </p>
            {activeSession && (
              <p className="text-[11px] text-[var(--taste-ink-muted)] tabular-nums">
                {activeSession.keystroke_count} ketikan · {activeSession.mouse_clicks_count || 0} klik · {activeSession.file_changes_count} file · {activeSession.git_commits_count} commit · Idle {formatDuration(liveIdleSeconds)} / {formatDuration(activeSession.idle_timeout_seconds || 600)}
              </p>
            )}
          </div>

          <div className="text-[32px] leading-[36px] font-semibold tracking-[-0.03em] text-[var(--taste-ink)] tabular-nums">
            {formatDuration(liveSeconds)}
          </div>
        </div>

        {activeSession && (
          <form onSubmit={handleClockOut} className="space-y-3 border-t border-[var(--taste-line)] bg-[var(--taste-surface)]/50 p-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                placeholder="Catatan hasil singkat..."
                value={closingNote}
                onChange={(e) => setClosingNote(e.target.value)}
                className="flex-1 rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 text-[13px] outline-none focus:border-[var(--taste-blue)]"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-[8px] border border-[var(--taste-blue)] bg-[var(--taste-blue)] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] active:scale-[0.98] disabled:opacity-50"
              >
                {busy ? 'Menutup...' : 'Clock-out'}
              </button>
            </div>
            {activeSession.schedule_id && (
              <label className="flex items-center gap-2 text-[12px] text-[var(--taste-ink-soft)]">
                <input
                  type="checkbox"
                  checked={markDone}
                  onChange={(e) => setMarkDone(e.target.checked)}
                />
                Tandai task terkait sebagai done
              </label>
            )}
          </form>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
          Tugas Hari Ini ({visibleSchedules.length})
        </h2>

        {loading ? (
          <p className="text-[13px] text-[var(--taste-ink-soft)]">Memuat...</p>
        ) : visibleSchedules.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--taste-line)] p-5 text-[13px] text-[var(--taste-ink-soft)]">
            Belum ada tugas hari ini. Tambah dari menu Schedule atau `/bos`.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--taste-line)] overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
            {visibleSchedules.map((item, idx) => {
              const tag = item.tag || 'feature'
              const tagClass = TAG_STYLES[tag] || 'bg-[#f3f4f6] text-[#374151]'
              const canStart = !activeSession && item.status !== 'done' && item.status !== 'skipped'
              const q = searchQuery.trim().toLowerCase()
  const visibleSchedules = q
    ? schedules.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          (s.project_code || '').toLowerCase().includes(q) ||
          (s.tag || '').toLowerCase().includes(q),
      )
    : schedules

  return (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 px-4 py-3 transition-colors duration-150 hover:bg-[var(--taste-surface)] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-[var(--taste-line)] text-[11px] font-semibold tabular-nums text-[var(--taste-ink)]"
                      style={{ borderTopColor: item.project_color || '#2563eb' }}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-[var(--taste-ink)]">
                        {item.title}
                      </p>
                      <p className="text-[12px] text-[var(--taste-ink-muted)] tabular-nums">
                        {item.project_code} · {item.target_minutes} menit · {item.status}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tagClass}`}>
                      {tag}
                    </span>
                    {canStart && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleClockIn(item)}
                        className="rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[12px] font-medium text-[var(--taste-ink)] transition-colors hover:border-[#d4d4d4] active:scale-[0.97] disabled:opacity-50"
                      >
                        Clock-in
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
