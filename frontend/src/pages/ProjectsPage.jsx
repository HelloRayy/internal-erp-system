import { useEffect, useState } from 'react'
import { createProject, deleteProject, listProjects, updateProject } from '../api'
import AlertDialog from '../components/AlertDialog'
import { formatMoney, formatRate } from '../lib/format'

const EMPTY_FORM = {
  code: '',
  name: '',
  description: '',
  repo_path: '',
  hourly_rate: '150000',
  budget_hours: '20',
  currency: 'IDR',
  color: '#2563eb',
  status: 'active',
}

const STATUS_TABS = [
  { id: 'all', label: 'Semua' },
  { id: 'active', label: 'Active' },
  { id: 'paused', label: 'Paused' },
  { id: 'archived', label: 'Archived' },
]

const COLOR_SWATCHES = ['#2563eb', '#16a34a', '#f97316', '#ef4444', '#0f172a']

export default function ProjectsPage({ searchQuery = '', onOpenProject }) {
  const [projects, setProjects] = useState([])
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  async function load() {
    setError('')
    try {
      const data = await listProjects()
      setProjects(data.projects || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    if (!modalOpen) return
    function onKey(e) {
      if (e.key === 'Escape') setModalOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modalOpen])

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setModalOpen(true)
  }

  function openEdit(project) {
    setEditingId(project.id)
    setForm({
      code: project.code,
      name: project.name,
      description: project.description || '',
      repo_path: project.repo_path || '',
      hourly_rate: String(project.hourly_rate ?? 0),
      budget_hours: String(project.budget_hours ?? 0),
      currency: project.currency || 'IDR',
      color: project.color || '#2563eb',
      status: project.status || 'active',
    })
    setModalOpen(true)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      const payload = {
        ...form,
        hourly_rate: Number(form.hourly_rate || 0),
        budget_hours: Number(form.budget_hours || 0),
      }
      if (editingId) {
        await updateProject(editingId, payload)
      } else {
        await createProject(payload)
      }
      setModalOpen(false)
      setEditingId(null)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleArchiveToggle(project) {
    setError('')
    const nextStatus = project.status === 'archived' ? 'active' : 'archived'
    try {
      await updateProject(project.id, {
        code: project.code,
        name: project.name,
        description: project.description || '',
        brief_doc: project.brief_doc || '',
        repo_path: project.repo_path || '',
        hourly_rate: project.hourly_rate,
        budget_hours: project.budget_hours || 0,
        currency: project.currency,
        color: project.color,
        status: nextStatus,
      })
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  function handleDelete(project) {
    setConfirmDelete(project)
  }

  async function confirmDeleteProject() {
    if (!confirmDelete) return
    setDeleting(true)
    setError('')
    try {
      await deleteProject(confirmDelete.id)
      setConfirmDelete(null)
      await load()
    } catch (err) {
      setError(err.message)
      setConfirmDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  const q = searchQuery.trim().toLowerCase()
  const visibleProjects = projects.filter((p) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false
    if (!q) return true
    return p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)
  })

  const estTotal = Number(form.hourly_rate || 0) * Number(form.budget_hours || 0)

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--taste-ink)]">
            Projects
          </h1>
          <p className="mt-0.5 text-[12px] text-[var(--taste-ink-soft)]">
            Kelola daftar project, tarif per jam, dan batas budget jam kerja.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="rounded-[8px] bg-[var(--taste-blue)] px-3.5 py-2 text-[12px] font-medium text-white transition-colors hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] active:scale-[0.97]"
        >
          + New project
        </button>
      </div>

      {error && <p role="alert" className="text-[13px] text-[#b91c1c]">{error}</p>}

      <div className="flex items-center justify-between border-b border-[var(--taste-line)]">
        <div className="flex gap-5" role="tablist">
          {STATUS_TABS.map((t) => {
            const active = statusFilter === t.id
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(t.id)}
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
          {visibleProjects.length} project
        </span>
      </div>

      {loading ? (
        <p className="text-[13px] text-[var(--taste-ink-soft)]">Memuat...</p>
      ) : visibleProjects.length === 0 ? (
        <div className="rounded-[12px] border border-[var(--taste-line)] p-6 text-[13px] text-[var(--taste-ink-soft)]">
          Belum ada project di kategori ini. Klik <b>+ New project</b> untuk membuat.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visibleProjects.map((p) => {
            const hasBudget = p.budget_hours > 0
            const used = Number(p.used_hours || 0)
            const pct = hasBudget ? Math.min(100, Math.round((used / p.budget_hours) * 100)) : 0
            return (
              <div
                key={p.id}
                className="taste-dotted taste-card-hover flex flex-col justify-between gap-3 rounded-[12px] border border-[var(--taste-line)] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenProject?.(p.id)}
                    className="min-w-0 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: p.color || '#2563eb' }}
                        aria-hidden="true"
                      />
                      <span className="text-[12px] font-semibold text-[var(--taste-ink-soft)]">
                        {p.code}
                      </span>
                      <span className="rounded-full bg-[var(--taste-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--taste-ink-muted)]">
                        {p.status}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[14px] font-semibold text-[var(--taste-ink)] hover:underline">
                      {p.name}
                    </p>
                  </button>

                  <span className="shrink-0 text-[12px] font-semibold text-[var(--taste-ink)] tabular-nums">
                    {formatRate(p.hourly_rate, p.currency)}
                  </span>
                </div>

                {p.description && (
                  <p className="line-clamp-2 text-[12px] leading-[18px] text-[var(--taste-ink-soft)]">
                    {p.description}
                  </p>
                )}

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] text-[var(--taste-ink-muted)] tabular-nums">
                    <span>
                      {hasBudget
                        ? `Terpakai ${used.toFixed(1)}j / ${p.budget_hours}j (${pct}%)`
                        : `Tercatat ${used.toFixed(1)}j`}
                    </span>
                    {p.repo_path && (
                      <span className="max-w-[200px] truncate font-mono">{p.repo_path}</span>
                    )}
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
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--taste-line)] pt-2.5 text-[12px]">
                  <button
                    type="button"
                    onClick={() => onOpenProject?.(p.id)}
                    className="font-medium text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]"
                  >
                    Buka Detail →
                  </button>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="rounded-[6px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--taste-ink)] hover:bg-[var(--taste-surface)]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleArchiveToggle(p)}
                      className="rounded-[6px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--taste-ink-soft)] hover:bg-[var(--taste-surface)]"
                    >
                      {p.status === 'archived' ? 'Aktifkan' : 'Arsipkan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="rounded-[6px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[11px] font-medium text-[#b91c1c] hover:bg-[#fee2e2]"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-40 grid place-items-center bg-black/15 p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] space-y-3.5 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-5 shadow-[0_12px_32px_rgba(0,0,0,0.08)]"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[var(--taste-ink)]">
                {editingId ? 'Edit project' : 'New project'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup"
                className="rounded-[6px] px-2 py-0.5 text-[18px] text-[var(--taste-ink-muted)] hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
              >
                ×
              </button>
            </div>

            <div className="grid grid-cols-[96px_1fr] gap-2">
              <input
                type="text"
                required
                placeholder="PRJ-01"
                aria-label="Kode project"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 text-[13px] outline-none focus:border-[var(--taste-blue)]"
              />
              <input
                type="text"
                required
                placeholder="Nama project"
                aria-label="Nama project"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 text-[13px] outline-none focus:border-[var(--taste-blue)]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[75000, 150000, 250000].map((rateOpt) => {
                const active = Number(form.hourly_rate) === rateOpt
                return (
                  <button
                    key={rateOpt}
                    type="button"
                    onClick={() => setForm({ ...form, hourly_rate: String(rateOpt) })}
                    className={`rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--taste-blue)] text-white'
                        : 'bg-[var(--taste-surface)] text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]'
                    }`}
                  >
                    Rp {rateOpt / 1000}rb
                  </button>
                )
              })}
              <input
                type="number"
                min="0"
                step="any"
                required
                placeholder="Tarif custom"
                aria-label="Tarif per jam"
                value={form.hourly_rate}
                onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })}
                className="w-28 rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[12px] tabular-nums outline-none focus:border-[var(--taste-blue)]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[10, 20, 40].map((bOpt) => {
                const active = Number(form.budget_hours) === bOpt
                return (
                  <button
                    key={bOpt}
                    type="button"
                    onClick={() => setForm({ ...form, budget_hours: String(bOpt) })}
                    className={`rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--taste-blue)] text-white'
                        : 'bg-[var(--taste-surface)] text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]'
                    }`}
                  >
                    {bOpt} jam
                  </button>
                )
              })}
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Budget jam"
                aria-label="Budget jam"
                value={form.budget_hours}
                onChange={(e) => setForm({ ...form, budget_hours: e.target.value })}
                className="w-28 rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[12px] tabular-nums outline-none focus:border-[var(--taste-blue)]"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {COLOR_SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    aria-label={`Warna ${c}`}
                    className={`h-5 w-5 rounded-full border-2 border-white ${
                      form.color === c ? 'ring-2 ring-[var(--taste-ink)]' : 'ring-1 ring-[var(--taste-line)]'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <div className="flex gap-2">
                <select
                  aria-label="Mata uang"
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                  className="rounded-[8px] border border-[var(--taste-line)] bg-white px-2 py-1 text-[12px] outline-none"
                >
                  <option value="IDR">IDR</option>
                  <option value="USD">USD</option>
                </select>
                {editingId && (
                  <select
                    aria-label="Status"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="rounded-[8px] border border-[var(--taste-line)] bg-white px-2 py-1 text-[12px] outline-none"
                  >
                    <option value="active">active</option>
                    <option value="paused">paused</option>
                    <option value="archived">archived</option>
                  </select>
                )}
              </div>
            </div>

            <input
              type="text"
              placeholder="Deskripsi singkat (opsional)"
              aria-label="Deskripsi singkat"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 text-[13px] outline-none focus:border-[var(--taste-blue)]"
            />

            <input
              type="text"
              placeholder="Path repo lokal (opsional)"
              aria-label="Path repo lokal"
              value={form.repo_path}
              onChange={(e) => setForm({ ...form, repo_path: e.target.value })}
              className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 font-mono text-[12px] outline-none focus:border-[var(--taste-blue)]"
            />

            <div className="flex items-center justify-between rounded-[8px] bg-[var(--taste-surface)] px-3 py-2 text-[12px] text-[var(--taste-ink-soft)]">
              <span>Estimasi total</span>
              <b className="text-[13px] font-semibold text-[var(--taste-ink)] tabular-nums">
                {formatMoney(estTotal, form.currency)}
              </b>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[var(--taste-ink)] hover:bg-[var(--taste-surface)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-[8px] bg-[var(--taste-blue)] px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      <AlertDialog
        open={Boolean(confirmDelete)}
        title="Hapus project?"
        description={
          confirmDelete
            ? `Project ${confirmDelete.code} (${confirmDelete.name}) beserta data terkait akan dihapus permanen.`
            : ''
        }
        confirmLabel="Hapus"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={confirmDeleteProject}
      />
    </section>
  )
}
