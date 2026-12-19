import { useEffect, useState } from 'react'
import {
  clockIn,
  getActiveSession,
  getProject,
  listProjectSchedules,
  patchSchedule,
  updateProject,
} from '../api'
import { formatMoney, formatRate } from '../lib/format'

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
  const [activeSession, setActiveSession] = useState(null)
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [briefOpen, setBriefOpen] = useState(false)
  const [editingBrief, setEditingBrief] = useState(false)
  const [briefDraft, setBriefDraft] = useState('')
  const [expandedCpIds, setExpandedCpIds] = useState({})
  const [applied, setApplied] = useState(false)
  const [copiedRepo, setCopiedRepo] = useState(false)

  async function load() {
    if (!projectId) return
    setError('')
    setLoading(true)
    try {
      const [prjRes, schRes, sessRes] = await Promise.all([
        getProject(projectId),
        listProjectSchedules(projectId),
        getActiveSession(),
      ])
      setProject(prjRes.project)
      setBriefDraft(prjRes.project?.brief_doc || '')
      setCheckpoints(schRes.schedules || [])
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

  function toggleCpDetail(id) {
    setExpandedCpIds((prev) => ({ ...prev, [id]: !prev[id] }))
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
  const contractValue = hasBudget ? Number(project.hourly_rate || 0) * Number(project.budget_hours || 0) : 0
  const featureDeliverables = (() => {
    const raw = (project.brief_doc || '').trim()
    if (raw) {
      const lines = raw
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => /^([-*]|\d+\.)\s+/.test(line))
        .map((line) => line.replace(/^([-*]|\d+\.)\s+/, ''))
      if (lines.length > 0) return lines.slice(0, 6)
    }
    if (checkpoints.length > 0) {
      return checkpoints.slice(0, 6).map((cp) => cp.title)
    }
    return project.description ? [project.description] : []
  })()

  async function handleCopyRepo() {
    if (!project?.repo_path) return
    try {
      await navigator.clipboard.writeText(project.repo_path)
      setCopiedRepo(true)
      setTimeout(() => setCopiedRepo(false), 1800)
    } catch {
      // Abaikan jika clipboard API tidak tersedia
    }
  }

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
              className="rounded-[8px] bg-[var(--taste-blue)] px-3.5 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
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

          <dt className="text-[var(--taste-ink-muted)]">Nilai Kontrak</dt>
          <dd className="font-medium text-[var(--taste-ink)] tabular-nums">
            {hasBudget
              ? `${formatMoney(contractValue, project.currency)} (${project.budget_hours} jam)`
              : 'Sesuai realisasi jam kerja'}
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
              <dd className="flex flex-wrap items-center gap-2">
                <span className="break-all font-mono text-[12px] text-[var(--taste-ink-soft)]">
                  {project.repo_path}
                </span>
                <button
                  type="button"
                  onClick={handleCopyRepo}
                  className="rounded-[6px] border border-[var(--taste-line)] bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
                >
                  {copiedRepo ? 'Tersalin' : 'Salin'}
                </button>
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
          className="taste-card-hover flex w-full items-center justify-between gap-4 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-4 py-3.5 text-left hover:bg-[#fafafa]"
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
                      className="rounded-[8px] bg-[var(--taste-blue)] px-4 py-1.5 text-[12px] font-medium text-white disabled:opacity-50"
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

      {/* Daftar Fitur & Kriteria Selesai */}
      <section className="space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--taste-line)] pb-2">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
            Daftar Fitur & Kriteria Selesai
          </h2>
          <button
            type="button"
            onClick={() => setBriefOpen(true)}
            className="text-[12px] font-medium text-[var(--taste-blue)] hover:underline"
          >
            Edit PRD
          </button>
        </div>

        {featureDeliverables.length === 0 ? (
          <p className="py-2 text-[13px] text-[var(--taste-ink-muted)]">
            Belum ada daftar fitur yang dirinci. Tambahkan poin scope di Dokumen Brief / PRD.
          </p>
        ) : (
          <ul className="space-y-2 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-4">
            {featureDeliverables.map((item, i) => (
              <li key={i} className="flex items-start gap-2.5 text-[13px] leading-[20px] text-[var(--taste-ink)]">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--taste-blue)]" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Checkpoints */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--taste-line)] pb-2">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
            Roadmap Checkpoint (dari PM)
          </h2>
          <span className="text-[12px] text-[var(--taste-ink-muted)] tabular-nums">
            {checkpoints.length} tahap
          </span>
        </div>

        {checkpoints.length === 0 ? (
          <p className="py-4 text-[13px] text-[var(--taste-ink-muted)]">
            Belum ada tahapan checkpoint dari PM untuk project ini.
          </p>
        ) : (
          <div className="rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-5">
            {checkpoints.map((cp, idx) => {
              const tag = cp.tag || 'feature'
              const tagClass = TAG_STYLES[tag] || 'bg-[#f3f4f6] text-[#374151]'
              const isOpen = Boolean(expandedCpIds[cp.id])
              const isLast = idx === checkpoints.length - 1
              return (
                <div key={cp.id} className="flex gap-3.5">
                  <div className="flex w-[26px] shrink-0 flex-col items-center">
                    <span className="grid h-[26px] w-[26px] place-items-center rounded-full border-[1.5px] border-[var(--taste-line)] bg-[var(--taste-surface)] text-[12px] font-semibold text-[var(--taste-ink)] tabular-nums">
                      {idx + 1}
                    </span>
                    {!isLast && <div className="my-1 min-h-[16px] w-[1.5px] flex-1 bg-[var(--taste-line)]" />}
                  </div>

                  <div className={`min-w-0 flex-1 ${isLast ? '' : 'pb-4'}`}>
                    <p className="text-[14px] font-semibold text-[var(--taste-ink)]">
                      {cp.title}
                    </p>

                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="text-[12px] text-[var(--taste-ink-muted)] tabular-nums">
                        {cp.target_minutes} menit
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tagClass}`}>
                        {tag}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleCpDetail(cp.id)}
                      aria-expanded={isOpen}
                      className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-medium text-[var(--taste-ink-muted)] transition-colors hover:text-[var(--taste-ink)]"
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        className={`transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
                        aria-hidden="true"
                      >
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                      <span>{isOpen ? 'Tutup detail' : 'Lihat detail'}</span>
                    </button>

                    {isOpen && (
                      <p className="mt-1.5 text-[13px] leading-[19px] text-[var(--taste-ink-soft)]">
                        {cp.standup_note || 'Target: Selesaikan tahapan ini sesuai dokumen brief PM.'}
                      </p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Work Order Acceptance (Enterprise Footer) */}
      <footer className="overflow-hidden rounded-[12px] border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e8f0] bg-[#f8fafc] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded-[6px] border border-[#cbd5e1] bg-white text-[#334155]">
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
            <span className="text-[12px] font-semibold tracking-[0.02em] text-[#0f172a]">
              Otorisasi Penugasan (Work Order · {project.code})
            </span>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              isCurrentShift
                ? 'border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]'
                : 'border-[#e2e8f0] bg-white text-[#475569]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isCurrentShift ? 'animate-pulse bg-[#16a34a]' : 'bg-[#94a3b8]'
              }`}
            />
            {isCurrentShift ? 'Aktif · Shift Berjalan' : 'Menunggu Persetujuan'}
          </span>
        </div>

        <div className="grid grid-cols-2 divide-y divide-[#f1f5f9] border-b border-[#e2e8f0] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[#64748b]">Tarif Kontrak (Snapshot)</p>
            <p className="mt-1 text-[13px] font-semibold text-[#0f172a] tabular-nums">
              {formatRate(project.hourly_rate, project.currency)}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[#64748b]">Alokasi Budget</p>
            <p className="mt-1 text-[13px] font-semibold text-[#0f172a] tabular-nums">
              {project.budget_hours ? `${project.budget_hours} Jam` : 'Sesuai Realisasi'}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[#64748b]">Audit & Pencatatan</p>
            <p className="mt-1 text-[13px] font-semibold text-[#0f172a]">
              Git & Aktivitas Lokal
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[#64748b]">Kebijakan Idle</p>
            <p className="mt-1 text-[13px] font-semibold text-[#0f172a] tabular-nums">
              Auto-pause 10 Menit
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 bg-[#fcfcfd] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-[540px] text-[12px] leading-[18px] text-[#475569]">
            {isCurrentShift
              ? 'Penugasan telah disetujui dan sesi kerja sedang tercatat sesuai tarif snapshot kontrak.'
              : 'Dengan menerima penugasan ini, tarif snapshot terkunci untuk sesi berjalan dan log aktivitas dicatat otomatis sesuai standar operasional internal.'}
          </p>

          {isCurrentShift ? (
            <button
              type="button"
              onClick={onOpenTimer}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[8px] border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-2 text-[12px] font-semibold text-[#15803d] transition-colors hover:bg-[#dcfce7] active:scale-[0.98]"
            >
              <span>Pantau Sesi di Timer</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || Boolean(activeSession)}
              onClick={handleApplyProject}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[8px] bg-[var(--taste-blue)] px-4 py-2 text-[12px] font-semibold text-white transition-all hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.24)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>
                {busy
                  ? 'Mengaktifkan Penugasan...'
                  : activeSession
                    ? 'Selesaikan Shift Aktif Dulu'
                    : 'Terima Penugasan & Mulai Shift'}
              </span>
              {!busy && !activeSession && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              )}
            </button>
          )}
        </div>
      </footer>
    </article>
  )
}
