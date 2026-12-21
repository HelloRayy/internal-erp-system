import { useEffect, useState } from 'react'
import {
  clockIn,
  getActiveSession,
  getAgyUsage,
  getProject,
  listProjectSchedules,
  patchSchedule,
  updateProject,
} from '../api'
import { extractGeminiQuota, formatQuotaDelta } from '../lib/agyQuota'
import { formatMoney, formatRate } from '../lib/format'

const TAG_STYLES = {
  feature: 'bg-[#dbeafe] text-[#1d4ed8]',
  bugfix: 'bg-[#fee2e2] text-[#b91c1c]',
  refactor: 'bg-[#ffedd5] text-[#c2410c]',
  docs: 'bg-[#f3f4f6] text-[#374151]',
  ops: 'bg-[#ede9fe] text-[#5b21b6]',
  design: 'bg-[#dcfce7] text-[#166534]',
}

const PRIORITY_STYLES = {
  urgent: 'border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]',
  high: 'border-[#fed7aa] bg-[#fff7ed] text-[#c2410c]',
  normal: 'border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]',
  low: 'border-[#e2e8f0] bg-[#f8fafc] text-[#475569]',
}

const PRIORITY_LABELS = {
  urgent: 'Urgent',
  high: 'High',
  normal: 'Normal',
  low: 'Low',
}

const DEFAULT_DOD_ITEMS = [
  'Build produksi berjalan bersih tanpa error atau warning fatal.',
  'Seluruh checkpoint dan acceptance criteria terverifikasi.',
  'Perubahan kode sudah di-commit dan push ke repository target.',
]

function parseLines(text) {
  return (text || '')
    .split('\n')
    .map((line) => line.trim().replace(/^([-*]|\d+\.)\s+/, ''))
    .filter(Boolean)
}

function parseResourceLinks(text) {
  return (text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf('|')
      if (idx > 0) {
        return { label: line.slice(0, idx).trim(), url: line.slice(idx + 1).trim() }
      }
      return { label: line.replace(/^https?:\/\//, '').split('/')[0] || 'Resource', url: line }
    })
    .filter((item) => item.url)
}

const FILTER_TABS = [
  { id: 'all', label: 'Semua' },
  { id: 'planned', label: 'Planned' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'done', label: 'Done' },
]

export default function ProjectDetailPage({
  projectId,
  onBack,
  onSessionChange,
  onOpenReports,
  onOpenCheckpoint,
}) {
  const [project, setProject] = useState(null)
  const [checkpoints, setCheckpoints] = useState([])
  const [activeSession, setActiveSession] = useState(null)
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [agyUsage, setAgyUsage] = useState(null)
  const [agyRefreshing, setAgyRefreshing] = useState(false)

  const [briefOpen, setBriefOpen] = useState(false)
  const [editingBrief, setEditingBrief] = useState(false)
  const [briefDraft, setBriefDraft] = useState('')
  const [specForm, setSpecForm] = useState({
    priority: 'normal',
    due_date: '',
    in_scope: '',
    out_of_scope: '',
    dod_items: '',
    resource_links: '',
  })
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
      const prj = prjRes.project
      setProject(prj)
      setBriefDraft(prj?.brief_doc || '')
      setSpecForm({
        priority: prj?.priority || 'normal',
        due_date: prj?.due_date || '',
        in_scope: prj?.in_scope || '',
        out_of_scope: prj?.out_of_scope || '',
        dod_items: prj?.dod_items || '',
        resource_links: prj?.resource_links || '',
      })
      setCheckpoints(schRes.schedules || [])
      const sess = sessRes.active ? sessRes.session : null
      setActiveSession(sess)
      if (sess && Number(sess.project_id) === Number(projectId)) {
        getAgyUsage(false).then(setAgyUsage).catch(() => {})
      } else {
        setAgyUsage(null)
      }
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
        priority: specForm.priority || 'normal',
        due_date: specForm.due_date || '',
        in_scope: specForm.in_scope || '',
        out_of_scope: specForm.out_of_scope || '',
        dod_items: specForm.dod_items || '',
        resource_links: specForm.resource_links || '',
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
          priority: project.priority || 'normal',
          due_date: project.due_date || '',
          in_scope: project.in_scope || '',
          out_of_scope: project.out_of_scope || '',
          dod_items: project.dod_items || '',
          resource_links: project.resource_links || '',
        })
      }
      setApplied(true)
      if (!activeSession) {
        await clockIn({ project_id: project.id })
        await onSessionChange?.()
      }
      await load()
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
      await onSessionChange?.()
      if (schedule && onOpenCheckpoint) {
        onOpenCheckpoint(projectId, schedule.id)
      } else {
        await load()
      }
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
  const priority = project.priority || 'normal'
  const priorityClass = PRIORITY_STYLES[priority] || PRIORITY_STYLES.normal
  const priorityLabel = PRIORITY_LABELS[priority] || 'Normal'
  const resourceLinks = parseResourceLinks(project.resource_links)
  const inScopeItems = (() => {
    const explicit = parseLines(project.in_scope)
    if (explicit.length > 0) return explicit
    const fromBrief = parseLines(project.brief_doc)
    if (fromBrief.length > 0) return fromBrief.slice(0, 6)
    if (checkpoints.length > 0) return checkpoints.slice(0, 6).map((cp) => cp.title)
    return project.description ? [project.description] : []
  })()
  const outOfScopeItems = parseLines(project.out_of_scope)
  const dodItems = (() => {
    const explicit = parseLines(project.dod_items)
    return explicit.length > 0 ? explicit : DEFAULT_DOD_ITEMS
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
    <article className="mx-auto max-w-[860px] space-y-8 pb-12">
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
          {isCurrentShift && (
            activeSession?.schedule_id && onOpenCheckpoint ? (
              <button
                type="button"
                onClick={() => onOpenCheckpoint(projectId, activeSession.schedule_id)}
                className="rounded-[8px] bg-[var(--taste-green-bg)] px-3 py-1.5 text-[12px] font-medium text-[var(--taste-green)] transition-opacity hover:opacity-90"
              >
                Shift Aktif · Buka Checkpoint
              </button>
            ) : (
              <span className="rounded-[8px] bg-[var(--taste-green-bg)] px-3 py-1.5 text-[12px] font-medium text-[var(--taste-green)]">
                Shift Aktif
              </span>
            )
          )}
        </div>
      </div>

      {error && <p role="alert" className="text-[13px] text-[#b91c1c]">{error}</p>}

      {/* Notion-style document header & properties */}
      <header className="space-y-4 border-b border-[var(--taste-line)] pb-6">
        <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-[var(--taste-ink-muted)]">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: project.color || '#2563eb' }}
            aria-hidden="true"
          />
          <span>{project.code}</span>
          <span>·</span>
          <span>{project.status}</span>
          <span className={`ml-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${priorityClass}`}>
            Prioritas: {priorityLabel}
          </span>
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

          <dt className="text-[var(--taste-ink-muted)]">Target Deadline</dt>
          <dd className="font-medium text-[var(--taste-ink)] tabular-nums">
            {project.due_date || 'Belum ditentukan'}
          </dd>

          {isCurrentShift && activeSession?.agy_start_5h >= 0 && (() => {
            const cur = extractGeminiQuota(agyUsage)
            const d5 = cur ? formatQuotaDelta(activeSession.agy_start_5h, cur.f5h) : null
            const dw = cur ? formatQuotaDelta(activeSession.agy_start_weekly, cur.fWeekly) : null
            const start5Pct = Math.round(activeSession.agy_start_5h * 100)
            const cur5Pct = cur?.f5h != null ? Math.round(cur.f5h * 100) : start5Pct
            const curWPct = cur?.fWeekly != null ? Math.round(cur.fWeekly * 100) : Math.round((activeSession.agy_start_weekly || 0) * 100)
            return (
              <>
                <dt className="text-[var(--taste-ink-muted)]">Kuota AI Sesi</dt>
                <dd className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--taste-line)] bg-[var(--taste-surface)] px-2 py-0.5 text-[12px] font-medium text-[var(--taste-ink)]">
                    <span>5 Jam: {cur5Pct}%</span>
                    {d5 && <span className={`font-semibold ${d5.tone}`}>({d5.text})</span>}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--taste-line)] bg-[var(--taste-surface)] px-2 py-0.5 text-[12px] font-medium text-[var(--taste-ink)]">
                    <span>Mingguan: {curWPct}%</span>
                    {dw && <span className={`font-semibold ${dw.tone}`}>({dw.text})</span>}
                  </span>
                  <button
                    type="button"
                    onClick={handleRefreshAgy}
                    disabled={agyRefreshing}
                    className="rounded-[6px] border border-[var(--taste-line)] bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)] disabled:opacity-50"
                  >
                    {agyRefreshing ? '...' : 'Cek'}
                  </button>
                </dd>
              </>
            )
          })()}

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

          {resourceLinks.length > 0 && (
            <>
              <dt className="text-[var(--taste-ink-muted)]">Resource Teknis</dt>
              <dd className="flex flex-wrap gap-1.5">
                {resourceLinks.map((res, idx) => (
                  <a
                    key={idx}
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--taste-line)] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[var(--taste-blue)] transition-colors hover:bg-[#eff6ff]"
                  >
                    <span>{res.label}</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                ))}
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
                <form onSubmit={handleSaveBrief} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[var(--taste-ink-muted)]">Prioritas</span>
                      <select
                        value={specForm.priority}
                        onChange={(e) => setSpecForm({ ...specForm, priority: e.target.value })}
                        className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1.5 text-[12px] outline-none focus:border-[var(--taste-blue)]"
                      >
                        <option value="urgent">Urgent</option>
                        <option value="high">High</option>
                        <option value="normal">Normal</option>
                        <option value="low">Low</option>
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[var(--taste-ink-muted)]">Target Deadline</span>
                      <input
                        type="date"
                        value={specForm.due_date}
                        onChange={(e) => setSpecForm({ ...specForm, due_date: e.target.value })}
                        className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1.5 text-[12px] outline-none focus:border-[var(--taste-blue)]"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--taste-ink-muted)]">
                      In-Scope / Fitur Wajib (1 per baris)
                    </span>
                    <textarea
                      rows={4}
                      value={specForm.in_scope}
                      onChange={(e) => setSpecForm({ ...specForm, in_scope: e.target.value })}
                      placeholder="Autentikasi JWT&#10;CRUD Project & Checkpoint"
                      className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white p-2.5 text-[12px] outline-none focus:border-[var(--taste-blue)]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--taste-ink-muted)]">
                      Out-of-Scope / Tidak Termasuk (1 per baris)
                    </span>
                    <textarea
                      rows={3}
                      value={specForm.out_of_scope}
                      onChange={(e) => setSpecForm({ ...specForm, out_of_scope: e.target.value })}
                      placeholder="Integrasi payment gateway eksternal&#10;Aplikasi mobile native"
                      className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white p-2.5 text-[12px] outline-none focus:border-[var(--taste-blue)]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--taste-ink-muted)]">
                      Definition of Done (1 per baris)
                    </span>
                    <textarea
                      rows={3}
                      value={specForm.dod_items}
                      onChange={(e) => setSpecForm({ ...specForm, dod_items: e.target.value })}
                      placeholder="Build produksi lolos tanpa error&#10;Commit & push ke main"
                      className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white p-2.5 text-[12px] outline-none focus:border-[var(--taste-blue)]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--taste-ink-muted)]">
                      Resource Teknis (Label|URL per baris)
                    </span>
                    <textarea
                      rows={2}
                      value={specForm.resource_links}
                      onChange={(e) => setSpecForm({ ...specForm, resource_links: e.target.value })}
                      placeholder="Figma|https://figma.com/...&#10;API Docs|https://..."
                      className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white p-2.5 font-mono text-[12px] outline-none focus:border-[var(--taste-blue)]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--taste-ink-muted)]">
                      Dokumen Brief / PRD Lengkap
                    </span>
                    <textarea
                      rows={8}
                      value={briefDraft}
                      onChange={(e) => setBriefDraft(e.target.value)}
                      placeholder={'Tulis PRD / brief dari Project Manager di sini...\n\n1. Tujuan:\n2. Scope:\n3. Kriteria Selesai:'}
                      className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white p-3 font-mono text-[12px] leading-[20px] text-[var(--taste-ink)] outline-none focus:border-[var(--taste-blue)]"
                    />
                  </label>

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
                      Simpan Spec & Brief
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

      {/* Batasan Scope (In-Scope vs Out-of-Scope) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--taste-line)] pb-2">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
            Batasan Scope & Daftar Fitur
          </h2>
          <button
            type="button"
            onClick={() => {
              setEditingBrief(true)
              setBriefOpen(true)
            }}
            className="text-[12px] font-medium text-[var(--taste-blue)] hover:underline"
          >
            Edit Spec & Scope
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-4">
            <p className="text-[12px] font-semibold text-[#15803d]">
              In-Scope (Wajib Dikerjakan)
            </p>
            {inScopeItems.length === 0 ? (
              <p className="mt-2 text-[12px] text-[var(--taste-ink-muted)]">
                Belum ada rincian fitur wajib.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2">
                {inScopeItems.map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-[13px] leading-[19px] text-[var(--taste-ink)]">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#16a34a]" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-[12px] border border-[var(--taste-line)] bg-[#fafafa] p-4">
            <p className="text-[12px] font-semibold text-[#475569]">
              Out-of-Scope (Di Luar Kontrak)
            </p>
            {outOfScopeItems.length === 0 ? (
              <p className="mt-2 text-[12px] leading-[18px] text-[var(--taste-ink-muted)]">
                Tidak ada pengecualian khusus yang dicatat PM. Fitur di luar PRD perlu konfirmasi ulang.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2">
                {outOfScopeItems.map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-[13px] leading-[19px] text-[var(--taste-ink-soft)]">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#94a3b8]" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Definition of Done (Standar Rilis) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--taste-line)] pb-2">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
            Definition of Done (Standar Rilis)
          </h2>
          <span className="text-[12px] text-[var(--taste-ink-muted)] tabular-nums">
            {dodItems.length} kriteria
          </span>
        </div>
        <ul className="space-y-2 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-4">
          {dodItems.map((item, i) => (
            <li key={i} className="flex items-start gap-2.5 text-[13px] leading-[20px] text-[var(--taste-ink)]">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#2563eb"
                strokeWidth="2.2"
                className="mt-1 shrink-0"
                aria-hidden="true"
              >
                <path d="m9 12 2 2 4-4" />
                <circle cx="12" cy="12" r="9" />
              </svg>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Checkpoints */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--taste-line)] pb-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
              Roadmap Checkpoint (dari PM)
            </h2>
            <span className="text-[12px] text-[var(--taste-ink-muted)] tabular-nums">
              ({visibleCheckpoints.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-[6px] px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[var(--taste-blue)] text-white'
                      : 'text-[var(--taste-ink-soft)] hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </div>

        {visibleCheckpoints.length === 0 ? (
          <p className="py-4 text-[13px] text-[var(--taste-ink-muted)]">
            {checkpoints.length === 0
              ? 'Belum ada tahapan checkpoint dari PM untuk project ini.'
              : 'Tidak ada checkpoint dengan status ini.'}
          </p>
        ) : (
          <div className="rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-5">
            {visibleCheckpoints.map((cp, idx) => {
              const tag = cp.tag || 'feature'
              const tagClass = TAG_STYLES[tag] || 'bg-[#f3f4f6] text-[#374151]'
              const isOpen = Boolean(expandedCpIds[cp.id])
              const isLast = idx === visibleCheckpoints.length - 1
              return (
                <div key={cp.id} className="flex gap-3.5">
                  <div className="flex w-[26px] shrink-0 flex-col items-center">
                    <span className="grid h-[26px] w-[26px] place-items-center rounded-full border-[1.5px] border-[var(--taste-line)] bg-[var(--taste-surface)] text-[12px] font-semibold text-[var(--taste-ink)] tabular-nums">
                      {idx + 1}
                    </span>
                    {!isLast && <div className="my-1 min-h-[16px] w-[1.5px] flex-1 bg-[var(--taste-line)]" />}
                  </div>

                  <div className={`min-w-0 flex-1 ${isLast ? '' : 'pb-4'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenCheckpoint?.(projectId, cp.id)}
                        className="text-left text-[14px] font-semibold text-[var(--taste-ink)] transition-colors hover:text-[var(--taste-blue)]"
                      >
                        {cp.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenCheckpoint?.(projectId, cp.id)}
                        className="rounded-[6px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-2.5 py-1 text-[11px] font-medium text-[var(--taste-ink)] transition-colors hover:bg-[var(--taste-surface)]"
                      >
                        {cp.status === 'done' ? 'Lihat' : 'Kerjakan \u2192'}
                      </button>
                    </div>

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
            activeSession?.schedule_id && onOpenCheckpoint ? (
              <button
                type="button"
                onClick={() => onOpenCheckpoint(projectId, activeSession.schedule_id)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[8px] border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-2 text-[12px] font-semibold text-[#15803d] transition-colors hover:bg-[#dcfce7] active:scale-[0.98]"
              >
                <span>Buka Checkpoint Aktif</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </button>
            ) : (
              <span className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[8px] border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-2 text-[12px] font-semibold text-[#15803d]">
                Shift Sedang Berjalan
              </span>
            )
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
