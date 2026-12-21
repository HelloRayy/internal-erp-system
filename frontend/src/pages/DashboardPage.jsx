import { useEffect, useState } from 'react'
import {
  clockIn,
  clockOut,
  getActiveSession,
  getAgyUsage,
  getDashboardSummary,
  listProjects,
  listSchedules,
} from '../api'
import { formatQuotaDelta } from '../lib/agyQuota'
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

export default function DashboardPage({ user, searchQuery = '', onNavigate, onOpenProject, onOpenCheckpoint }) {
  const [projects, setProjects] = useState([])
  const [schedules, setSchedules] = useState([])
  const [summary, setSummary] = useState(null)
  const [range, setRange] = useState('7d')
  const [activeSession, setActiveSession] = useState(null)
  const [nowMs, setNowMs] = useState(Date.now())
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [agyUsage, setAgyUsage] = useState(null)
  const [agyRefreshing, setAgyRefreshing] = useState(false)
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
      getAgyUsage(false).then(setAgyUsage).catch(() => {})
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

  async function handleRefreshAgy() {
    setAgyRefreshing(true)
    try {
      const data = await getAgyUsage(true)
      setAgyUsage(data)
    } catch {
      // ignore
    } finally {
      setAgyRefreshing(false)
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
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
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
            onClick={() =>
              onOpenCheckpoint
                ? onOpenCheckpoint(activeSession.project_id, activeSession.schedule_id)
                : onOpenProject?.(activeSession.project_id)
            }
            onKeyDown={(e) =>
              e.key === 'Enter' &&
              (onOpenCheckpoint
                ? onOpenCheckpoint(activeSession.project_id, activeSession.schedule_id)
                : onOpenProject?.(activeSession.project_id))
            }
            className="taste-card-hover relative flex w-full max-w-[380px] cursor-pointer items-center justify-between gap-3 overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-3.5 py-2.5 pb-3 hover:bg-[#fafafa]"
            title="Buka project aktif"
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
                className="grid h-8 w-8 place-items-center rounded-full bg-[var(--taste-blue)] text-white transition-colors duration-150 hover:bg-[#dc2626] active:scale-[0.94] disabled:opacity-50"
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
            onClick={() => onNavigate('projects')}
            className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-1.5 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
          >
            Shift Off · Pilih Project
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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

      {agyUsage?.available && agyUsage.groups?.some((g) => g.name.toLowerCase().includes('gemini')) && (
        <section aria-label="Kuota AI Antigravity" className="rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
                Kuota AI (agy)
              </h2>
              <p className="text-[12px] text-[var(--taste-ink-muted)]">
                Sisa limit 5 jam dan mingguan resmi dari Antigravity CLI
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefreshAgy}
              disabled={agyRefreshing}
              className="rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)] disabled:opacity-50"
            >
              {agyRefreshing ? 'Memuat...' : 'Cek Kuota'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {agyUsage.groups
              .filter((grp) => grp.name.toLowerCase().includes('gemini'))
              .map((grp) => (
              <div
                key={grp.name}
                className="rounded-[10px] border border-[var(--taste-line)] bg-[var(--taste-surface)]/40 p-3.5"
              >
                <div className="mb-2.5 text-[13px] font-semibold text-[var(--taste-ink)]">
                  {grp.name}
                </div>
                <div className="space-y-2.5">
                  {(grp.buckets || []).map((b) => {
                    const pct = Math.max(0, Math.min(100, Math.round((b.remaining_fraction ?? 0) * 100)))
                    const barColor =
                      pct > 50
                        ? 'bg-[var(--taste-green)]'
                        : pct > 20
                          ? 'bg-[var(--taste-orange)]'
                          : 'bg-[#dc2626]'
                    const resetLabel = b.reset_time
                      ? new Date(b.reset_time).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : ''
                    const sessionDelta =
                      b.id === 'gemini-5h' && activeSession?.agy_start_5h >= 0
                        ? formatQuotaDelta(activeSession.agy_start_5h, b.remaining_fraction)
                        : b.id === 'gemini-weekly' && activeSession?.agy_start_weekly >= 0
                          ? formatQuotaDelta(activeSession.agy_start_weekly, b.remaining_fraction)
                          : null
                    return (
                      <div key={b.id} className="space-y-1">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="font-medium text-[var(--taste-ink-soft)]">
                            {b.window === '5h' ? 'Limit 5 Jam' : b.window === 'weekly' ? 'Limit Mingguan' : b.name}
                          </span>
                          <span className="font-semibold text-[var(--taste-ink)] tabular-nums">
                            {pct}%
                            {sessionDelta && (
                              <span className={`ml-1.5 ${sessionDelta.tone}`}>
                                ({sessionDelta.text} sesi ini)
                              </span>
                            )}
                            {resetLabel && (
                              <span className="ml-1.5 font-normal text-[var(--taste-ink-muted)]">
                                · reset {resetLabel}
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--taste-line)]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
            Project Aktif ({filteredProjects.length})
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {filteredProjects.map((p) => {
              const hasBudget = p.budget_hours > 0
              const used = Number(p.used_hours || 0)
              const isCurrent = activeSession?.project_id === p.id
              return (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenProject?.(p.id)}
                  onKeyDown={(e) => e.key === 'Enter' && onOpenProject?.(p.id)}
                  className="taste-dotted taste-card-hover flex min-h-[220px] cursor-pointer flex-col justify-between gap-3 rounded-[12px] border border-[var(--taste-line)] p-4"
                >
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--taste-ink-soft)]">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: p.color || '#2563eb' }}
                        aria-hidden="true"
                      />
                      {p.code}
                    </span>
                    <p className="line-clamp-2 text-[14px] leading-[18px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
                      {p.name}
                    </p>
                  </div>

                  <div className="space-y-0.5">
                    <div className="text-[28px] leading-[32px] font-semibold tracking-[-0.03em] text-[var(--taste-ink)] tabular-nums">
                      {used.toFixed(1)}j
                    </div>
                    <p className="text-[12px] text-[var(--taste-ink-muted)] tabular-nums">
                      {hasBudget ? `dari ${p.budget_hours}j budget` : 'tanpa batas budget'}
                    </p>
                    <p className="text-[12px] font-medium text-[var(--taste-ink-soft)] tabular-nums">
                      {formatRate(p.hourly_rate, p.currency)}
                    </p>
                  </div>

                  {isCurrent ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        if (onOpenCheckpoint && activeSession?.schedule_id) {
                          onOpenCheckpoint(p.id, activeSession.schedule_id)
                        } else {
                          onOpenProject?.(p.id)
                        }
                      }}
                      className="w-full rounded-[8px] bg-[var(--taste-green-bg)] px-3 py-1.5 text-[12px] font-medium text-[var(--taste-green)]"
                    >
                      Shift aktif
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpenProject?.(p.id)
                      }}
                      className="w-full rounded-[8px] bg-[var(--taste-blue)] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] active:scale-[0.97]"
                    >
                      Lihat Detail
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
              Tugas Hari Ini ({filteredSchedules.length})
            </h2>
            <span className="rounded-full bg-[var(--taste-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--taste-ink-soft)] tabular-nums">
              {plannedCount} planned · {inProgressCount} active · {doneCount} done
            </span>
          </div>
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
                  className="flex flex-col gap-2.5 px-4 py-3 transition-colors duration-150 hover:bg-[var(--taste-surface)] sm:flex-row sm:items-center sm:justify-between"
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
