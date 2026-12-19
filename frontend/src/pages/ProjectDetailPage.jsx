import { useEffect, useState } from 'react'
import {
  clockIn,
  createSchedule,
  getActiveSession,
  getProject,
  getProjectReport,
  listProjectSchedules,
  patchSchedule,
  updateProject,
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
  const [newBrief, setNewBrief] = useState('')

  const [briefOpen, setBriefOpen] = useState(false)
  const [editingBrief, setEditingBrief] = useState(false)
  const [briefDraft, setBriefDraft] = useState('')
  const [applied, setApplied] = useState(false)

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
      setBriefDraft(prjRes.project?.brief_doc || '')
      setCheckpoints(schRes.schedules || [])
      setSessions((repRes.sessions || []).slice(0, 6))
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

  useEffect(() => {
    if (!briefOpen) return
    function onKey(e) {
      if (e.key === 'Escape') setBriefOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [briefOpen])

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
        target_minutes: 60,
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

  async function handleSaveBrief(e) {
    e.preventDefault()
    if (!project) return
    setBusy(true)
    setError('')
    try {
      await updateProject(project.id, {
        code: project.code,
        name: project.name,
        description: project.description || '',
        brief_doc: briefDraft,
        repo_path: project.repo_path || '',
        hourly_rate: project.hourly_rate,
        budget_hours: project.budget_hours || 0,
        currency: project.currency || 'IDR',
        color: project.color || '#2563eb',
        status: project.status || 'active',
      })
      setEditingBrief(false)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleApplyProject() {
    if (!project) return
    setBusy(true)
    setError('')
    try {
      if (project.status !== 'active') {
        await updateProject(project.id, {
          code: project.code,
          name: project.name,
          description: project.description || '',
          brief_doc: project.brief_doc || '',
          repo_path: project.repo_path || '',
          hourly_rate: project.hourly_rate,
          budget_hours: project.budget_hours || 0,
          currency: project.currency || 'IDR',
          color: project.color || '#2563eb',
          status: 'active',
        })
      }
      setApplied(true)
      if (!activeSession) {
        await clockIn({ project_id: project.id })
        onOpenTimer()
      } else {
        await load()
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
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
    return (
      <div className="mx-auto max-w-[740px] py-6 text-[13px] text-[var(--taste-ink-soft)]">
        Memuat dokumen project...
      </div>
    )
  }

  if (!project) {
    return (
      <div className="mx-auto max-w-[740px] space-y-3 py-6">
        <button
          type="button"
          onClick={onBack}
          className="text-[13px] text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]"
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
    <article className="mx-auto max-w-[740px] space-y-8 pb-12">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="text-[13px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:text-[var(--taste-ink)]"
        >
          ← Overview
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenReports}
            className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-1.5 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
          >
            Laporan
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

      {/* Notion-style document header & properties */}
      <header className="space-y-4 border-b border-[var(--taste-line)] pb-6">
        <div className="flex items-center gap-2 text-[12px] font-medium text-[var(--taste-ink-muted)]">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: project.color || '#2563eb' }}
            aria-hidden="true"
          />
          <span>{project.code}</span>
          <span>·</span>
          <span>{project.status}</span>
        </div>

        <h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.025em] text-[var(--taste-ink)]">
          {project.name}
        </h1>

        <p className="text-[15px] leading-[24px] text-[var(--taste-ink-soft)]">
          {project.description || 'Belum ada deskripsi singkat untuk project ini.'}
        </p>

        <dl className="grid grid-cols-1 gap-y-2 pt-2 text-[13px] sm:grid-cols-[130px_1fr]">
          <dt className="text-[var(--taste-ink-muted)]">Tarif</dt>
          <dd className="font-medium text-[var(--taste-ink)] tabular-nums">
            {formatRate(project.hourly_rate, project.currency)}
          </dd>

          <dt className="text-[var(--taste-ink-muted)]">Kapasitas</dt>
          <dd className="flex items-center gap-3 tabular-nums">
            <span className="font-medium text-[var(--taste-ink)]">
              {used.toFixed(1)}j{hasBudget ? ` / ${project.budget_hours}j (${pct}%)` : ' tercatat'}
            </span>
            {hasBudget && (
              <span className="taste-hatched inline-block h-2 w-32 rounded-full p-0.5">
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${Math.max(pct > 0 ? 4 : 0, pct)}%`,
                    backgroundColor: project.color || '#2563eb',
                  }}
                />
              </span>
            )}
          </dd>

          <dt className="text-[var(--taste-ink-muted)]">Checkpoint</dt>
          <dd className="text-[var(--taste-ink)] tabular-nums">
            {doneCount} dari {checkpoints.length} selesai
          </dd>

          {project.repo_path && (
            <>
              <dt className="text-[var(--taste-ink-muted)]">Repository</dt>
              <dd className="break-all font-mono text-[12px] text-[var(--taste-ink-soft)]">
                {project.repo_path}
              </dd>
            </>
          )}
        </dl>
      </header>

      {/* Dokumen Brief / PRD Card (klik buka sidebar kanan) */}
      <section>
        <button
          type="button"
          onClick={() => setBriefOpen(true)}
          className="flex w-full items-center justify-between gap-4 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-4 py-3.5 text-left transition-colors duration-150 hover:bg-[var(--taste-surface)]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-[#dbeafe] text-[#1d4ed8]">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[var(--taste-ink)]">
                Dokumen Brief / PRD (dari PM)
              </p>
              <p className="truncate text-[12px] text-[var(--taste-ink-soft)]">
                {project.brief_doc || project.description || 'Klik untuk membaca atau menulis dokumen PRD project ini.'}
              </p>
            </div>
          </div>
          <span className="shrink-0 text-[12px] font-medium text-[var(--taste-ink-soft)]">
            Buka →
          </span>
        </button>
      </section>

      {briefOpen && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/[0.04]" onClick={() => setBriefOpen(false)}>
          <aside
            aria-label="Dokumen Brief / PRD"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-[540px] flex-col border-l border-[var(--taste-line)] bg-[var(--taste-ground)] shadow-[-8px_0_24px_rgba(0,0,0,0.04)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--taste-line)] px-6 py-4">
              <div>
                <p className="text-[11px] font-medium text-[var(--taste-ink-muted)]">
                  {project.code} · Dokumen PM
                </p>
                <h2 className="text-[15px] font-semibold text-[var(--taste-ink)]">
                  {project.name}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBrief((v) => !v)}
                  className="rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[12px] font-medium text-[var(--taste-ink-soft)] hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
                >
                  {editingBrief ? 'Preview' : 'Edit'}
                </button>
                <button
                  type="button"
                  onClick={() => setBriefOpen(false)}
                  aria-label="Tutup panel dokumen"
                  className="rounded-[8px] px-2 py-1 text-[16px] text-[var(--taste-ink-muted)] hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6">
              {editingBrief ? (
                <form onSubmit={handleSaveBrief} className="space-y-3">
                  <textarea
                    rows={16}
                    value={briefDraft}
                    onChange={(e) => setBriefDraft(e.target.value)}
                    placeholder={'Tulis PRD / brief dari Project Manager di sini...\n\n1. Tujuan:\n2. Scope:\n3. Kriteria Selesai:'}
                    className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white p-3.5 font-mono text-[13px] leading-[21px] text-[var(--taste-ink)] outline-none focus:border-[var(--taste-blue)]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingBrief(false)}
                      className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-1.5 text-[12px] font-medium text-[var(--taste-ink-soft)]"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-[8px] bg-[var(--taste-ink)] px-4 py-1.5 text-[12px] font-medium text-white disabled:opacity-50"
                    >
                      Simpan Brief
                    </button>
                  </div>
                </form>
              ) : (
                <div className="whitespace-pre-wrap text-[14px] leading-[24px] text-[var(--taste-ink-soft)]">
                  {project.brief_doc || (
                    `Latar Belakang\n${project.description || 'Dokumen brief teknis untuk project ini.'}\n\nTarget & Kriteria Selesai\n- Selesaikan seluruh checkpoint secara bertahap.\n- Pastikan setiap perubahan terverifikasi dan tercatat pada sesi kerja.`
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Checkpoints */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--taste-line)]">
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
                  className={`-mb-px border-b-2 pb-2 text-[13px] font-medium transition-colors ${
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
            {visibleCheckpoints.length} item
          </span>
        </div>

        {visibleCheckpoints.length === 0 ? (
          <p className="py-4 text-[13px] text-[var(--taste-ink-muted)]">
            Belum ada checkpoint di tab ini.
          </p>
        ) : (
          <ul className="space-y-1">
            {visibleCheckpoints.map((cp) => {
              const isDone = cp.status === 'done'
              const tag = cp.tag || 'feature'
              const tagClass = TAG_STYLES[tag] || 'bg-[#f3f4f6] text-[#374151]'
              const canStart = !activeSession && !isDone && cp.status !== 'skipped'
              return (
                <li
                  key={cp.id}
                  className="group flex items-start justify-between gap-3 rounded-[8px] px-2.5 py-2.5 transition-colors hover:bg-[var(--taste-surface)]/70"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleDone(cp)}
                      aria-label={`Tandai ${cp.title} ${isDone ? 'belum selesai' : 'selesai'}`}
                      className={`mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border text-[10px] transition-colors ${
                        isDone
                          ? 'border-[var(--taste-ink)] bg-[var(--taste-ink)] text-white'
                          : 'border-[#c4c4c4] bg-white text-transparent hover:border-[var(--taste-ink)]'
                      }`}
                    >
                      ✓
                    </button>
                    <div className="min-w-0">
                      <p className={`text-[14px] leading-[20px] font-medium ${isDone ? 'text-[var(--taste-ink-muted)] line-through' : 'text-[var(--taste-ink)]'}`}>
                        {cp.title}
                      </p>
                      {cp.standup_note && (
                        <p className="mt-1 text-[13px] leading-[19px] text-[var(--taste-ink-soft)]">
                          {cp.standup_note}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-[var(--taste-ink-muted)] tabular-nums">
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
                        className="rounded-[6px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--taste-ink)] opacity-90 transition-opacity hover:border-[#d4d4d4] group-hover:opacity-100 disabled:opacity-40"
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
      </section>

      {sessions.length > 0 && (
        <section className="space-y-3 border-t border-[var(--taste-line)] pt-6">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
            Catatan Sesi Terakhir
          </h2>
          <ul className="space-y-2 text-[13px]">
            {sessions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[var(--taste-ink-muted)] tabular-nums">
                    {new Date(s.started_at).toLocaleDateString('id-ID')}
                  </span>
                  <span className="mx-2 text-[var(--taste-line)]">·</span>
                  <span className="text-[var(--taste-ink)]">
                    {s.closing_note || 'Tanpa catatan hasil'}
                  </span>
                </div>
                <span className="text-[12px] font-medium text-[var(--taste-ink-soft)] tabular-nums">
                  {formatShortDuration(s.active_seconds)} · {formatMoney(s.earned_amount, project.currency)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Applied This Project footer */}
      <footer className="flex flex-col gap-3 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-surface)]/50 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[14px] font-semibold text-[var(--taste-ink)]">
            {applied || isCurrentShift ? 'Applied to this project' : 'Siap kerjakan brief dari PM ini?'}
          </p>
          <p className="mt-0.5 text-[12px] text-[var(--taste-ink-soft)]">
            {isCurrentShift
              ? 'Shift kamu sedang berjalan di project ini.'
              : 'Klik tombol di kanan untuk menerima project dan langsung mulai shift (Clock-in).'}
          </p>
        </div>

        {isCurrentShift ? (
          <button
            type="button"
            onClick={onOpenTimer}
            className="shrink-0 rounded-[8px] bg-[var(--taste-green-bg)] px-4 py-2 text-[13px] font-medium text-[var(--taste-green)]"
          >
            Applied · Buka Timer
          </button>
        ) : (
          <button
            type="button"
            disabled={busy || Boolean(activeSession)}
            onClick={handleApplyProject}
            className="shrink-0 rounded-[8px] bg-[var(--taste-ink)] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#2e2e2e] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {activeSession ? 'Selesaikan shift aktif dulu' : 'Applied this project'}
          </button>
        )}
      </footer>
      {/* Floating chat-style checkpoint composer */}
      <form
        onSubmit={handleAddCheckpoint}
        className="sticky bottom-4 z-20 space-y-2 rounded-[14px] border border-[var(--taste-line)] bg-white/95 p-3 shadow-[0_8px_24px_rgba(0,0,0,0.06)] backdrop-blur-sm transition-colors focus-within:border-[var(--taste-blue)]"
      >
        <input
          type="text"
          required
          placeholder="Tulis checkpoint baru... (Enter untuk kirim)"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          className="w-full bg-transparent px-1 text-[14px] font-medium text-[var(--taste-ink)] outline-none placeholder:font-normal placeholder:text-[var(--taste-ink-muted)]"
        />
        {newTitle.trim().length > 0 && (
          <input
            type="text"
            placeholder="Brief singkat / kriteria selesai (opsional)"
            value={newBrief}
            onChange={(e) => setNewBrief(e.target.value)}
            className="w-full bg-transparent px-1 text-[12px] text-[var(--taste-ink-soft)] outline-none placeholder:text-[var(--taste-ink-muted)]"
          />
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--taste-line)] pt-2">
          <div className="flex flex-wrap gap-1">
            {['feature', 'bugfix', 'refactor', 'docs', 'ops', 'design'].map((tagOpt) => {
              const active = newTag === tagOpt
              return (
                <button
                  key={tagOpt}
                  type="button"
                  onClick={() => setNewTag(tagOpt)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[var(--taste-ink)] text-white'
                      : 'bg-[var(--taste-surface)] text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]'
                  }`}
                >
                  {tagOpt}
                </button>
              )
            })}
          </div>
          <button
            type="submit"
            disabled={busy || !newTitle.trim()}
            className="rounded-[8px] bg-[var(--taste-ink)] px-3 py-1 text-[12px] font-medium text-white transition-colors hover:bg-[#2e2e2e] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
          >
            + Kirim
          </button>
        </div>
      </form>
    </article>
  )
}
