import { useEffect, useState } from 'react'
import { createClient, deleteClient, listClients, updateClient } from '../api'
import { formatMoney } from '../lib/format'

const EMPTY_FORM = {
  name: '',
  company: '',
  email: '',
  phone: '',
  payment_terms_days: 14,
  notes: '',
  status: 'active',
}

export default function ClientsPage() {
  const [clients, setClients] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const res = await listClients()
      setClients(res.clients || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const visible = clients.filter((c) => filter === 'all' || c.status === filter)
  const activeCount = clients.filter((c) => c.status === 'active').length
  const totalLifetime = clients.reduce((sum, c) => sum + Number(c.total_revenue || 0), 0)

  function openCreate() {
    setEditing(null)
    setForm(EMPTY_FORM)
    setModalOpen(true)
  }

  function openEdit(c) {
    setEditing(c)
    setForm({
      name: c.name || '',
      company: c.company || '',
      email: c.email || '',
      phone: c.phone || '',
      payment_terms_days: c.payment_terms_days || 14,
      notes: c.notes || '',
      status: c.status || 'active',
    })
    setModalOpen(true)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const payload = {
        ...form,
        payment_terms_days: Number(form.payment_terms_days) || 14,
      }
      if (editing) {
        await updateClient(editing.id, payload)
      } else {
        await createClient(payload)
      }
      setModalOpen(false)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id) {
    try {
      await deleteClient(id)
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12px] text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--taste-line)] px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
                Clients
              </h1>
              <span className="rounded-full border border-[var(--taste-line)] bg-[var(--taste-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--taste-ink-soft)] tabular-nums">
                {clients.length}
              </span>
            </div>
            <p className="mt-0.5 text-[12px] text-[var(--taste-ink-soft)] tabular-nums">
              {activeCount} active · {formatMoney(totalLifetime)} lifetime revenue
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex gap-0.5 rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-surface)] p-0.5">
              {['all', 'active', 'inactive'].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`rounded-[6px] px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                    filter === f
                      ? 'bg-[var(--taste-ground)] text-[var(--taste-ink)] shadow-xs'
                      : 'text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="rounded-[8px] bg-[var(--taste-blue)] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[var(--taste-blue-hover)]"
            >
              + New client
            </button>
          </div>
        </div>

        <div className="hidden grid-cols-[1.6fr_110px_90px_140px_110px] items-center gap-3 border-b border-[var(--taste-line)] bg-[var(--taste-surface)] px-5 py-2.5 text-[11px] font-medium text-[var(--taste-ink-muted)] sm:grid">
          <div>Client</div>
          <div>Terms</div>
          <div>Projects</div>
          <div className="text-right">Revenue</div>
          <div className="text-right">Action</div>
        </div>

        {loading ? (
          <div className="p-6 text-[13px] text-[var(--taste-ink-soft)]">Memuat klien...</div>
        ) : visible.length === 0 ? (
          <div className="p-6 text-[13px] text-[var(--taste-ink-soft)]">
            Belum ada data klien.
          </div>
        ) : (
          visible.map((c) => {
            const initials = (c.company || c.name || 'CL')
              .split(' ')
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase() || '')
              .join('')
            return (
              <div
                key={c.id}
                className="grid grid-cols-1 items-center gap-3 border-b border-[var(--taste-line)] px-5 py-3 text-[13px] transition-colors last:border-b-0 hover:bg-[var(--taste-surface)] sm:grid-cols-[1.6fr_110px_90px_140px_110px]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-surface)] text-[11px] font-semibold text-[var(--taste-ink-soft)]">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[var(--taste-ink)]">
                      {c.company || c.name}
                    </div>
                    <div className="truncate text-[11px] text-[var(--taste-ink-soft)]">
                      {c.company ? c.name : ''}
                      {c.company && c.email ? ' · ' : ''}
                      {c.email || c.phone || ''}
                    </div>
                  </div>
                </div>

                <div>
                  <span className="inline-flex rounded-[6px] border border-[var(--taste-line)] bg-[var(--taste-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--taste-ink-soft)] tabular-nums">
                    Net {c.payment_terms_days}
                  </span>
                </div>

                <div className="text-[12px] text-[var(--taste-ink)] tabular-nums">
                  {c.projects_count} project
                </div>

                <div className="text-right">
                  <div className="font-semibold text-[var(--taste-ink)] tabular-nums">
                    {formatMoney(c.total_revenue)}
                  </div>
                  <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[var(--taste-ink-soft)]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        c.status === 'active'
                          ? 'bg-[var(--taste-green)]'
                          : 'bg-[var(--taste-ink-muted)]'
                      }`}
                    />
                    {c.status === 'active' ? 'Active' : 'Inactive'}
                  </div>
                </div>

                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="rounded-[6px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-2 py-1 text-[11px] font-medium text-[var(--taste-ink)] hover:bg-[var(--taste-surface)]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
                    className="rounded-[6px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/25 p-4 backdrop-blur-[1px]"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-[460px] rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-5 shadow-lg"
          >
            <h2 className="mb-3.5 text-[15px] font-semibold text-[var(--taste-ink)]">
              {editing ? 'Edit Client' : 'New Client'}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--taste-ink-soft)]">
                  Contact Name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-[8px] border border-[var(--taste-line)] px-2.5 py-1.5 text-[13px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--taste-ink-soft)]">
                  Company
                </label>
                <input
                  value={form.company}
                  onChange={(e) => setForm({ ...form, company: e.target.value })}
                  className="w-full rounded-[8px] border border-[var(--taste-line)] px-2.5 py-1.5 text-[13px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--taste-ink-soft)]">
                  Email
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-[8px] border border-[var(--taste-line)] px-2.5 py-1.5 text-[13px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--taste-ink-soft)]">
                  Payment Terms (Days)
                </label>
                <input
                  type="number"
                  min="1"
                  value={form.payment_terms_days}
                  onChange={(e) => setForm({ ...form, payment_terms_days: e.target.value })}
                  className="w-full rounded-[8px] border border-[var(--taste-line)] px-2.5 py-1.5 text-[13px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--taste-ink-soft)]">
                  Status
                </label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1.5 text-[13px]"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--taste-ink-soft)]">
                  Phone
                </label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-[8px] border border-[var(--taste-line)] px-2.5 py-1.5 text-[13px]"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2 border-t border-[var(--taste-line)] pt-3.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-[8px] border border-[var(--taste-line)] px-3 py-1.5 text-[12px] font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-[8px] bg-[var(--taste-blue)] px-3.5 py-1.5 text-[12px] font-medium text-white disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
