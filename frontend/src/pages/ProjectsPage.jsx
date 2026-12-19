import { useEffect, useState } from 'react'
import { createProject, deleteProject, listProjects, updateProject } from '../api'

const EMPTY_FORM = {
  code: '',
  name: '',
  description: '',
  repo_path: '',
  hourly_rate: '',
  budget_hours: '',
  currency: 'IDR',
  color: '#64748b',
  status: 'active',
}

function formatRate(amount, currency) {
  if (currency === 'USD') {
    return `$${Number(amount).toLocaleString('en-US')}/jam`
  }
  return `Rp ${Number(amount).toLocaleString('id-ID')}/jam`
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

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

  function handleEdit(project) {
    setEditingId(project.id)
    setForm({
      code: project.code,
      name: project.name,
      description: project.description || '',
      repo_path: project.repo_path || '',
      hourly_rate: String(project.hourly_rate ?? ''),
      budget_hours: String(project.budget_hours ?? ''),
      currency: project.currency || 'IDR',
      color: project.color || '#64748b',
      status: project.status || 'active',
    })
  }

  function resetForm() {
    setEditingId(null)
    setForm(EMPTY_FORM)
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
      resetForm()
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
        repo_path: project.repo_path || '',
        hourly_rate: project.hourly_rate,
        currency: project.currency,
        color: project.color,
        status: nextStatus,
      })
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleDelete(project) {
    if (!window.confirm(`Hapus project ${project.code} - ${project.name}?`)) return
    setError('')
    try {
      await deleteProject(project.id)
      if (editingId === project.id) resetForm()
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section className="space-y-8">
      <div>
        <h1 className="text-lg font-semibold">Projects & Rate Registry</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Daftar project dan tarif per jam. Perubahan tarif hanya berlaku untuk sesi baru.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 border border-neutral-300 p-4">
        <h2 className="text-sm font-semibold">
          {editingId ? 'Edit Project' : 'Tambah Project'}
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prj-code" className="block text-sm">Kode</label>
            <input
              id="prj-code"
              type="text"
              required
              placeholder="PRJ-01"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="prj-name" className="block text-sm">Nama Project</label>
            <input
              id="prj-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="prj-rate" className="block text-sm">Tarif per Jam</label>
            <input
              id="prj-rate"
              type="number"
              min="0"
              step="any"
              required
              value={form.hourly_rate}
              onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="prj-budget" className="block text-sm">Budget Jam (opsional)</label>
            <input
              id="prj-budget"
              type="number"
              min="0"
              step="any"
              placeholder="20"
              value={form.budget_hours}
              onChange={(e) => setForm({ ...form, budget_hours: e.target.value })}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="prj-currency" className="block text-sm">Mata Uang</label>
            <select
              id="prj-currency"
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            >
              <option value="IDR">IDR</option>
              <option value="USD">USD</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="prj-repo" className="block text-sm">Path Repo Lokal (opsional)</label>
            <input
              id="prj-repo"
              type="text"
              placeholder="/home/rayhan/Windows-D/project/..."
              value={form.repo_path}
              onChange={(e) => setForm({ ...form, repo_path: e.target.value })}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="prj-desc" className="block text-sm">Deskripsi Singkat</label>
            <input
              id="prj-desc"
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="prj-status" className="block text-sm">Status</label>
            <select
              id="prj-status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            >
              <option value="active">active</option>
              <option value="paused">paused</option>
              <option value="archived">archived</option>
            </select>
          </div>

          <div>
            <label htmlFor="prj-color" className="block text-sm">Label Warna</label>
            <input
              id="prj-color"
              type="color"
              value={form.color}
              onChange={(e) => setForm({ ...form, color: e.target.value })}
              className="mt-1 h-9 w-20 border border-neutral-300 p-1"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-700">{error}</p>
        )}

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className="border border-neutral-900 bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambah Project'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="border border-neutral-300 px-4 py-2 text-sm"
            >
              Batal
            </button>
          )}
        </div>
      </form>

      <div>
        <h2 className="text-sm font-semibold">Daftar Project ({projects.length})</h2>
        {loading ? (
          <p className="mt-2 text-sm text-neutral-600">Memuat...</p>
        ) : projects.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-600">Belum ada project.</p>
        ) : (
          <ul className="mt-3 divide-y divide-neutral-300 border border-neutral-300">
            {projects.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm">
                    <span
                      className="inline-block h-3 w-3 border border-neutral-300"
                      style={{ backgroundColor: p.color }}
                      aria-hidden="true"
                    />
                    <span className="font-semibold">{p.code}</span>
                    <span>{p.name}</span>
                    <span className="text-xs text-neutral-600">[{p.status}]</span>
                  </div>
                  <p className="text-sm text-neutral-700">
                    {formatRate(p.hourly_rate, p.currency)}
                    {p.budget_hours > 0 ? ` | Budget: ${Number(p.used_hours || 0).toFixed(1)}j / ${p.budget_hours}j` : ''}
                    {p.repo_path ? ` | ${p.repo_path}` : ''}
                  </p>
                  {p.description && (
                    <p className="text-xs text-neutral-600">{p.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() => handleEdit(p)}
                    className="border border-neutral-300 px-3 py-1"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchiveToggle(p)}
                    className="border border-neutral-300 px-3 py-1"
                  >
                    {p.status === 'archived' ? 'Aktifkan' : 'Arsipkan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(p)}
                    className="border border-neutral-300 px-3 py-1 text-red-700"
                  >
                    Hapus
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
