import { useEffect, useState } from 'react'
import {
  clockIn,
  clockOut,
  getActiveSession,
  getDashboardSummary,
  listProjects,
  listSchedules,
} from '../api'
import { formatDuration, formatMoney, formatRate } from '../lib/format'

const RANGE_TABS = [
  { id: 'today', label: 'Hari Ini' },
  { id: '7d', label: '7 Hari' },
  { id: '30d', label: '30 Hari' },
  { id: 'all', label: 'Semua' },
]

const TAG_STYLES = {
  feature: 'bg-[#dbeafe] text-[#1d4ed8]',
  bugfix: 'bg-[#fee2e2] text-[#b91c1c]',
  refactor: 'bg-[#ffedd5] text-[#c2410c]',
  docs: 'bg-[#f3f4f6] text-[#374151]',
  ops: 'bg-[#ede9fe] text-[#5b21b6]',
  design: 'bg-[#dcfce7] text-[#166534]',
}

export default function DashboardPage({ user, searchQuery = '', onNavigate }) {
  const [projects, setProjects] = useState([])
  const [schedules, setSchedules] = useState([])
  const [summary, setSummary] = useState(null)
  const [range, setRange] = useState('7d')
  const [activeSession, setActiveSession] = useState(null)
  const [nowMs, setNowMs] = useState(Date.now())
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load(showSpinner = true) {
    setError('')
    if (showSpinner) setLoading(true)
    try {
      const [prjData, schData, sessData, sumData] = await Promise.all([
        listProjects('active'),
        listSchedules(),
        getActiveSession(),
        getDashboardSummary(range),
      ])
      setProjects(prjData.projects || [])
      setSchedules(schData.schedules || [])
      setActiveSession(sessData.active ? sessData.session : null)
      setSummary(sumData)
      setNowMs(Date.now())
    } catch (err) {
      setError(err.message)
    } finally {
      if (showSpinner) setLoading(false)
    }
  }

  useEffect(() => {
    load(true)
  }, [range])

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [])

  useEffect(() => {
    const poll = setInterval(() => load(false), 10000)
    return () => clearInterval(poll)
  }, [range])

  async function handleClockIn(projectId, scheduleId = null, standupNote = '') {
    setError('')
    setBusy(true)
    try {
      await clockIn({
        project_id: projectId,
        schedule_id: scheduleId,
        standup_note: standupNote,
      })
      await load(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleQuickStop(e) {
    e.stopPropagation()
    setError('')
    setBusy(true)
    try {
      await clockOut({})
      await load(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const q = searchQuery.trim().toLowerCase()
  const filteredProjects = q
    ? projects.filter(
        (p) =>
          p.code.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q),
      )
    : projects
  const filteredSchedules = q
    ? schedules.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          (s.project_code || '').toLowerCase().includes(q) ||
          (s.tag || '').toLowerCase().includes(q),
      )
    : schedules

  const liveSeconds = activeSession
    ? Math.max(0, Math.floor((nowMs - new Date(activeSession.started_at).getTime()) / 1000))
    : 0
  const liveEarned = activeSession
    ? (liveSeconds / 3600) * Number(activeSession.hourly_rate_snapshot || 0)
    : 0

  const plannedCount = schedules.filter((s) => s.status === 'planned').length
  const inProgressCount = schedules.filter((s) => s.status === 'in_progress').length
  const doneCount = schedules.filter((s) => s.status === 'done').length

  return (
    <section className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--taste-ink)]">
            Overview
          </h1>
          <p className="mt-0.5 text-[12px] text-[var(--taste-ink-soft)]">
            {user.name} · {user.email}
          </p>
        </div>

        {activeSession ? (
          <div
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('timer')}
            onKeyDown={(e) => e.key === 'Enter' && onNavigate('timer')}
            className="relative flex w-full max-w-[380px] cursor-pointer items-center justify-between gap-3 overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-3.5 py-2.5 pb-3 transition-colors duration-150 hover:bg-[var(--taste-surface)]"
            title="Buka halaman Timer"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--taste-green)]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-[var(--taste-ink)]">
                  {activeSession.project_code} · {activeSession.project_name}
                </p>
                <p className="text-[11px] text-[var(--taste-ink-soft)] tabular-nums">
                  {formatMoney(liveEarned, activeSession.currency)} · +{formatMoney(activeSession.typing_bonus || 0, activeSession.currency)}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2.5">
              <span className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--taste-ink)] tabular-nums">
                {formatDuration(liveSeconds)}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={handleQuickStop}
                aria-label="Clock-out cepat"
                title="Clock-out"
                className="grid h-8 w-8 place-items-center rounded-full bg-[var(--taste-ink)] text-white transition-colors duration-150 hover:bg-[#dc2626] active:scale-[0.94] disabled:opacity-50"
              >
                <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
                  <rect width="10" height="10" rx="2" />
                </svg>
              </button>
            </div>
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[var(--taste-surface)]">
              <div className="h-full w-1/3 bg-[var(--taste-blue)]" />
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('timer')}
            className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-1.5 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
          >
            Shift Off · Buka Timer
          </button>
        )}
      </div>

      {error && <p role="alert" className="text-[13px] text-[#b91c1c]">{error}</p>}

      <div className="flex items-center justify-between border-b border-[var(--taste-line)]">
        <div className="flex gap-5" role="tablist" aria-label="Filter periode">
          {RANGE_TABS.map((item) => {
            const active = range === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRange(item.id)}
                className={`-mb-px border-b-2 pb-2.5 text-[13px] font-medium transition-colors duration-150 ${
                  active
                    ? 'border-[var(--taste-ink)] text-[var(--taste-ink)]'
                    : 'border-transparent text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => load(true)}
          disabled={loading}
          className="mb-2 rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)] disabled:opacity-50"
        >
          {loading ? '...' : 'Refresh'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="taste-dotted flex flex-col justify-between gap-3 rounded-[12px] border border-[var(--taste-line)] p-4">
          <div className="flex items-center justify-between text-[13px] text-[var(--taste-ink-soft)]">
            <span>Pendapatan + Bonus</span>
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--taste-blue)]" aria-hidden="true" />
          </div>
          <div className="text-[28px] leading-[34px] font-semibold tracking-[-0.03em] text-[var(--taste-ink)] tabular-nums">
            {summary ? formatMoney(summary.grand_total, 'IDR') : 'Rp 0'}
          </div>
          <div className="flex items-center gap-1.5 text-[12px] text-[var(--taste-ink-soft)] tabular-nums">
            <span className="grid h-4 w-4 place-items-center rounded-full bg-[var(--taste-green-bg)] text-[10px] font-semibold text-[var(--taste-green)]">+</span>
            <span>Bonus {summary ? formatMoney(summary.total_bonuses, 'IDR') : 'Rp 0'}</span>
          </div>
        </div>

        <div className="taste-dotted flex flex-col justify-between gap-3 rounded-[12px] border border-[var(--taste-line)] p-4">
          <div className="flex items-center justify-between text-[13px] text-[var(--taste-ink-soft)]">
            <span>Jam Aktif</span>
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--taste-orange)]" aria-hidden="true" />
          </div>
          <div className="text-[28px] leading-[34px] font-semibold tracking-[-0.03em] text-[var(--taste-ink)] tabular-nums">
            {summary ? formatDuration(summary.total_active_seconds) : '00:00:00'}
          </div>
          <div className="flex items-center gap-1.5 text-[12px] text-[var(--taste-ink-soft)]">
            <span className="grid h-4 w-4 place-items-center rounded-full bg-[var(--taste-green-bg)] text-[10px] font-semibold text-[var(--taste-green)]">+</span>
            <span>Tracked via watcher & evdev</span>
          </div>
        </div>

        <div className="taste-dotted flex flex-col justify-between gap-3 rounded-[12px] border border-[var(--taste-line)] p-4">
          <div className="flex items-center justify-between text-[13px] text-[var(--taste-ink-soft)]">
            <span>Sesi Selesai</span>
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--taste-green)]" aria-hidden="true" />
          </div>
          <div className="text-[28px] leading-[34px] font-semibold tracking-[-0.03em] text-[var(--taste-ink)] tabular-nums">
            {summary ? summary.total_sessions : 0}
          </div>
          <div className="flex items-center gap-1.5 text-[12px] text-[var(--taste-ink-soft)] tabular-nums">
            <span className="grid h-4 w-4 place-items-center rounded-full bg-[var(--taste-green-bg)] text-[10px] font-semibold text-[var(--taste-green)]">✓</span>
            <span>{projects.length} project aktif</span>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
          Workload Hari Ini
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            { label: 'Planned', count: plannedCount, color: '#9a9a9a', sub: 'Menunggu dikerjakan' },
            { label: 'In progress', count: inProgressCount, color: '#f97316', sub: 'Sedang berjalan' },
            { label: 'Done', count: doneCount, color: '#16a34a', sub: 'Selesai hari ini' },
          ].map((w) => (
            <div
              key={w.label}
              className="flex items-center justify-between rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <span
                  className="grid h-8 w-8 place-items-center rounded-full border-[2.5px] border-[var(--taste-surface)] text-[13px] font-semibold text-[var(--taste-ink)] tabular-nums"
                  style={{ borderTopColor: w.color }}
                >
                  {w.count}
                </span>
                <div>
                  <p className="text-[13px] font-medium text-[var(--taste-ink)]">{w.label}</p>
                  <p className="text-[11px] text-[var(--taste-ink-muted)]">{w.sub}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
            Project & Kapasitas ({filteredProjects.length})
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
          >
            Kelola Projects
          </button>
        </div>

        {loading ? (
          <p className="text-[13px] text-[var(--taste-ink-soft)]">Memuat...</p>
        ) : filteredProjects.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--taste-line)] p-4 text-[13px] text-[var(--taste-ink-soft)]">
            Tidak ada project aktif yang cocok.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProjects.map((p) => {
              const hasBudget = p.budget_hours > 0
              const used = Number(p.used_hours || 0)
              const pct = hasBudget ? Math.min(100, Math.round((used / p.budget_hours) * 100)) : 0
              const isCurrent = activeSession?.project_id === p.id
              return (
                <div
                  key={p.id}
                  className="taste-dotted flex flex-col justify-between gap-3 rounded-[12px] border border-[var(--taste-line)] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--taste-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--taste-ink-soft)]">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: p.color || '#2563eb' }}
                        aria-hidden="true"
                      />
                      {p.code}
                    </span>
                    <span className="text-[12px] font-semibold text-[var(--taste-ink)] tabular-nums">
                      {formatRate(p.hourly_rate, p.currency)}
                    </span>
                  </div>

                  <div>
                    <p className="truncate text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
                      {p.name}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[var(--taste-ink-soft)] tabular-nums">
                      {hasBudget
                        ? `Terpakai ${used.toFixed(1)}j dari ${p.budget_hours}j (${pct}%)`
                        : `Tercatat ${used.toFixed(1)}j · belum ada batas budget`}
                    </p>
                  </div>

                  <div className="taste-hatched h-2 rounded-full p-0.5">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${hasBudget ? Math.max(pct > 0 ? 4 : 0, pct) : used > 0 ? 18 : 0}%`,
                        backgroundColor: p.color || '#2563eb',
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--taste-line)] pt-2.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('reports')}
                      className="rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
                    >
                      Laporan
                    </button>

                    {isCurrent ? (
                      <button
                        type="button"
                        onClick={() => onNavigate('timer')}
                        className="rounded-full bg-[var(--taste-green-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--taste-green)]"
                      >
                        Shift aktif
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || Boolean(activeSession)}
                        onClick={() => handleClockIn(p.id)}
                        className="rounded-[8px] border border-[var(--taste-ink)] bg-[var(--taste-ink)] px-3 py-1 text-[12px] font-medium text-white transition-colors hover:bg-[#2e2e2e] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Clock-in
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
            Tugas Hari Ini ({filteredSchedules.length})
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('schedule')}
            className="rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
          >
            Kelola Schedule
          </button>
        </div>

        {loading ? (
          <p className="text-[13px] text-[var(--taste-ink-soft)]">Memuat...</p>
        ) : filteredSchedules.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--taste-line)] p-4 text-[13px] text-[var(--taste-ink-soft)]">
            Belum ada tugas untuk hari ini.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--taste-line)] overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
            {filteredSchedules.map((s, idx) => {
              const tag = s.tag || 'feature'
              const tagClass = TAG_STYLES[tag] || 'bg-[#f3f4f6] text-[#374151]'
              const canStart = !activeSession && s.status !== 'done' && s.status !== 'skipped'
              return (
                <li
                  key={s.id}
                  className="flex flex-col gap-3 px-4 py-3 transition-colors duration-150 hover:bg-[var(--taste-surface)] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-[var(--taste-line)] text-[11px] font-semibold tabular-nums text-[var(--taste-ink)]"
                      style={{ borderTopColor: s.project_color || '#2563eb' }}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-[var(--taste-ink)]">
                        {s.title}
                      </p>
                      <p className="text-[12px] text-[var(--taste-ink-muted)] tabular-nums">
                        {s.project_code} · {s.target_minutes} menit · {s.status}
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
                        onClick={() => handleClockIn(s.project_id, s.id, s.standup_note)}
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
