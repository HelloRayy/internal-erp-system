import { useEffect, useState } from 'react'
import {
  clockIn,
  createSchedule,
  getActiveSession,
  getProject,
  getProjectReport,
  listProjectSchedules,
  patchSchedule,
} from '../api'
import { formatMoney, formatRate, formatShortDuration } from '../lib/format'

const TAG_STYLES = {
  feature: 'bg-[#dbeafe] text-[#1d4ed8]',
  bugfix: 'bg-[#fee2e2] text-[#b91c1c]',
  refactor: 'bg-[#ffedd5] text-[#c2410c]',
  docs: 'bg-[#f3f4f6] text-[#374151]',
  ops: 'bg-[#ede9fe] text-[#5b21b6]',
  design: 'bg-[#dcfce7] text-[#166534]',
}

const FILTER_TABS = [
  { id: 'all', label: 'Semua' },
  { id: 'planned', label: 'Planned' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'done', label: 'Done' },
]

export default function ProjectDetailPage({ projectId, onBack, onOpenTimer, onOpenReports }) {
  const [project, setProject] = useState(null)
  const [checkpoints, setCheckpoints] = useState([])
  const [sessions, setSessions] = useState([])
  const [activeSession, setActiveSession] = useState(null)
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [newTitle, setNewTitle] = useState('')
  const [newTag, setNewTag] = useState('feature')
  const [newMinutes, setNewMinutes] = useState('60')
  const [newBrief, setNewBrief] = useState('')

  async function load() {
    if (!projectId) return
    setError('')
    setLoading(true)
    try {
      const [prjRes, schRes, repRes, sessRes] = await Promise.all([
        getProject(projectId),
        listProjectSchedules(projectId),
        getProjectReport(projectId),
        getActiveSession(),
      ])
      setProject(prjRes.project)
      setCheckpoints(schRes.schedules || [])
      setSessions((repRes.sessions || []).slice(0, 5))
      setActiveSession(sessRes.active ? sessRes.session : null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [projectId])

  async function handleAddCheckpoint(e) {
    e.preventDefault()
    if (!newTitle.trim()) return
    setBusy(true)
    setError('')
    try {
      await createSchedule({
        project_id: Number(projectId),
        title: newTitle.trim(),
        tag: newTag,
        target_minutes: Number(newMinutes || 60),
        standup_note: newBrief.trim(),
      })
      setNewTitle('')
      setNewBrief('')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleDone(cp) {
    const nextStatus = cp.status === 'done' ? 'planned' : 'done'
    setError('')
    try {
      await patchSchedule(cp.id, { status: nextStatus })
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleClockIn(schedule = null) {
    setBusy(true)
    setError('')
    try {
      await clockIn({
        project_id: Number(projectId),
        schedule_id: schedule ? schedule.id : null,
        standup_note: schedule?.standup_note || '',
      })
      onOpenTimer()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <p className="text-[13px] text-[var(--taste-ink-soft)]">Memuat detail project...</p>
  }

  if (!project) {
    return (
      <div className="space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-1.5 text-[12px] font-medium"
        >
          ← Kembali
        </button>
        <p className="text-[13px] text-[#b91c1c]">{error || 'Project tidak ditemukan.'}</p>
      </div>
    )
  }

  const hasBudget = project.budget_hours > 0
  const used = Number(project.used_hours || 0)
  const pct = hasBudget ? Math.min(100, Math.round((used / project.budget_hours) * 100)) : 0
  const isCurrentShift = activeSession?.project_id === project.id
  const visibleCheckpoints = filter === 'all'
    ? checkpoints
    : checkpoints.filter((c) => c.status === filter)
  const doneCount = checkpoints.filter((c) => c.status === 'done').length

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-1.5 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
        >
          ← Kembali ke Overview
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenReports}
            className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-1.5 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
          >
            Laporan Project
          </button>
          {isCurrentShift ? (
            <button
              type="button"
              onClick={onOpenTimer}
              className="rounded-[8px] bg-[var(--taste-green-bg)] px-3 py-1.5 text-[12px] font-medium text-[var(--taste-green)]"
            >
              Shift Aktif · Buka Timer
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || Boolean(activeSession)}
              onClick={() => handleClockIn(null)}
              className="rounded-[8px] bg-[var(--taste-ink)] px-3.5 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#2e2e2e] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Clock-in Project
            </button>
          )}
        </div>
      </div>

      {error && <p role="alert" className="text-[13px] text-[#b91c1c]">{error}</p>}

      <div className="taste-dotted space-y-4 rounded-[12px] border border-[var(--taste-line)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--taste-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--taste-ink-soft)]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: project.color || '#2563eb' }}
                aria-hidden="true"
              />
              {project.code}
            </span>
            <span className="rounded-full border border-[var(--taste-line)] bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--taste-ink-soft)]">
              {project.status}
            </span>
          </div>
          <span className="text-[13px] font-semibold text-[var(--taste-ink)] tabular-nums">
            {formatRate(project.hourly_rate, project.currency)}
          </span>
        </div>

        <div>
          <h1 className="text-[20px] leading-[26px] font-semibold tracking-[-0.02em] text-[var(--taste-ink)]">
            {project.name}
          </h1>
          <p className="mt-1.5 max-w-3xl text-[13px] leading-[20px] text-[var(--taste-ink-soft)]">
            {project.description || 'Belum ada deskripsi singkat untuk project ini.'}
          </p>
          {project.repo_path && (
            <p className="mt-2 font-mono text-[11px] text-[var(--taste-ink-muted)]">
              Repo: {project.repo_path}
            </p>
          )}
        </div>

        <div className="space-y-1.5 border-t border-[var(--taste-line)] pt-3">
          <div className="flex justify-between text-[12px] text-[var(--taste-ink-soft)] tabular-nums">
            <span>
              Kapasitas: <b className="text-[var(--taste-ink)]">{used.toFixed(1)}j</b>
              {hasBudget ? ` / ${project.budget_hours}j (${pct}%)` : ' tercatat'}
            </span>
            <span>Checkpoint selesai: {doneCount}/{checkpoints.length}</span>
          </div>
          <div className="taste-hatched h-2.5 rounded-full p-0.5">
            <div
              className="h-full rounded-full"
              style={{
                width: `${hasBudget ? Math.max(pct > 0 ? 4 : 0, pct) : used > 0 ? 18 : 0}%`,
                backgroundColor: project.color || '#2563eb',
              }}
            />
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--taste-line)]">
          <div className="flex gap-5" role="tablist">
            {FILTER_TABS.map((t) => {
              const active = filter === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(t.id)}
                  className={`-mb-px border-b-2 pb-2.5 text-[13px] font-medium transition-colors ${
                    active
                      ? 'border-[var(--taste-ink)] text-[var(--taste-ink)]'
                      : 'border-transparent text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]'
                  }`}
                >
                  {t.label}
                </button>
              )
            })}
          </div>
          <span className="pb-2 text-[12px] text-[var(--taste-ink-muted)] tabular-nums">
            {visibleCheckpoints.length} checkpoint
          </span>
        </div>

        <form
          onSubmit={handleAddCheckpoint}
          className="grid grid-cols-1 gap-2 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-3 sm:grid-cols-12"
        >
          <input
            type="text"
            required
            placeholder="Tambah checkpoint baru (misal: Implementasi auth middleware)..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="rounded-[8px] border border-[var(--taste-line)] px-3 py-1.5 text-[13px] outline-none focus:border-[var(--taste-blue)] sm:col-span-5"
          />
          <input
            type="text"
            placeholder="Brief singkat / kriteria beres (opsional)"
            value={newBrief}
            onChange={(e) => setNewBrief(e.target.value)}
            className="rounded-[8px] border border-[var(--taste-line)] px-3 py-1.5 text-[13px] outline-none focus:border-[var(--taste-blue)] sm:col-span-3"
          />
          <select
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            className="rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1.5 text-[12px] outline-none focus:border-[var(--taste-blue)] sm:col-span-2"
          >
            <option value="feature">feature</option>
            <option value="bugfix">bugfix</option>
            <option value="refactor">refactor</option>
            <option value="docs">docs</option>
            <option value="ops">ops</option>
            <option value="design">design</option>
          </select>
          <button
            type="submit"
            disabled={busy}
            className="rounded-[8px] bg-[var(--taste-ink)] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#2e2e2e] active:scale-[0.97] disabled:opacity-50 sm:col-span-2"
          >
            + Checkpoint
          </button>
        </form>

        {visibleCheckpoints.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--taste-line)] p-4 text-[13px] text-[var(--taste-ink-soft)]">
            Belum ada checkpoint di filter ini.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--taste-line)] overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
            {visibleCheckpoints.map((cp) => {
              const isDone = cp.status === 'done'
              const tag = cp.tag || 'feature'
              const tagClass = TAG_STYLES[tag] || 'bg-[#f3f4f6] text-[#374151]'
              const canStart = !activeSession && !isDone && cp.status !== 'skipped'
              return (
                <li
                  key={cp.id}
                  className="flex flex-col gap-2.5 px-4 py-3 transition-colors duration-150 hover:bg-[var(--taste-surface)] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleDone(cp)}
                      aria-label={`Tandai ${cp.title} ${isDone ? 'belum selesai' : 'selesai'}`}
                      className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px] transition-colors ${
                        isDone
                          ? 'border-[var(--taste-green)] bg-[var(--taste-green)] text-white'
                          : 'border-[#d4d4d4] bg-white text-transparent hover:border-[var(--taste-ink)]'
                      }`}
                    >
                      ✓
                    </button>
                    <div className="min-w-0">
                      <p className={`text-[13px] font-medium ${isDone ? 'text-[var(--taste-ink-muted)] line-through' : 'text-[var(--taste-ink)]'}`}>
                        {cp.title}
                      </p>
                      {cp.standup_note && (
                        <p className="mt-0.5 text-[12px] text-[var(--taste-ink-soft)]">
                          {cp.standup_note}
                        </p>
                      )}
                      <p className="mt-0.5 text-[11px] text-[var(--taste-ink-muted)] tabular-nums">
                        {cp.scheduled_date} · {cp.target_minutes} menit · {cp.status}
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
                        onClick={() => handleClockIn(cp)}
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

      {sessions.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
            Sesi Terakhir ({sessions.length})
          </h2>
          <ul className="divide-y divide-[var(--taste-line)] overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
            {sessions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[12px]">
                <div className="min-w-0">
                  <span className="font-medium text-[var(--taste-ink)]">
                    {new Date(s.started_at).toLocaleString('id-ID')}
                  </span>
                  {s.closing_note && (
                    <span className="ml-2 text-[var(--taste-ink-soft)]">· {s.closing_note}</span>
                  )}
                </div>
                <span className="font-medium text-[var(--taste-ink)] tabular-nums">
                  {formatShortDuration(s.active_seconds)} · {formatMoney(s.earned_amount, project.currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
