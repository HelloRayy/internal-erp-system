import { useEffect, useState } from 'react'
import {
  createProjectBonus,
  createProjectExpense,
  createProjectInvoice,
  deleteProjectBonus,
  deleteProjectExpense,
  deleteProjectInvoice,
  getProjectReport,
  listProjects,
  patchProjectInvoice,
} from '../api'

function formatMoney(amount, currency = 'IDR') {
  if (currency === 'USD') {
    return `$${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
  return `Rp ${Math.round(Number(amount || 0)).toLocaleString('id-ID')}`
}

function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds || 0))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return `${h}j ${m}m ${s}d`
}

export default function ReportsPage() {
  const [projects, setProjects] = useState([])
  const [projectId, setProjectId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [bonusTitle, setBonusTitle] = useState('')
  const [bonusAmount, setBonusAmount] = useState('')
  const [bonusNote, setBonusNote] = useState('')
  const [savingBonus, setSavingBonus] = useState(false)

  const [expenseTitle, setExpenseTitle] = useState('')
  const [expenseAmount, setExpenseAmount] = useState('')
  const [expenseNote, setExpenseNote] = useState('')
  const [savingExpense, setSavingExpense] = useState(false)

  const [invoiceLabel, setInvoiceLabel] = useState('')
  const [savingInvoice, setSavingInvoice] = useState(false)

  useEffect(() => {
    listProjects()
      .then((data) => {
        const list = data.projects || []
        setProjects(list)
        if (list.length > 0) {
          setProjectId(String(list[0].id))
        } else {
          setLoading(false)
        }
      })
      .catch((err) => {
        setError(err.message)
        setLoading(false)
      })
  }, [])

  async function loadReport(targetId = projectId, f = from, t = to) {
    if (!targetId) return
    setLoading(true)
    setError('')
    try {
      const data = await getProjectReport(targetId, f, t)
      setReport(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (projectId) loadReport(projectId, from, to)
  }, [projectId, from, to])

  async function handleAddBonus(e) {
    e.preventDefault()
    if (!projectId) return
    setSavingBonus(true)
    setError('')
    try {
      await createProjectBonus(projectId, {
        title: bonusTitle,
        amount: Number(bonusAmount || 0),
        currency: report?.project?.currency || 'IDR',
        note: bonusNote,
      })
      setBonusTitle('')
      setBonusAmount('')
      setBonusNote('')
      await loadReport(projectId, from, to)
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingBonus(false)
    }
  }

  async function handleDeleteBonus(bonusId) {
    if (!window.confirm('Hapus bonus milestone ini?')) return
    setError('')
    try {
      await deleteProjectBonus(projectId, bonusId)
      await loadReport(projectId, from, to)
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleAddExpense(e) {
    e.preventDefault()
    if (!projectId) return
    setSavingExpense(true)
    setError('')
    try {
      await createProjectExpense(projectId, {
        title: expenseTitle,
        amount: Number(expenseAmount || 0),
        currency: report?.project?.currency || 'IDR',
        note: expenseNote,
      })
      setExpenseTitle('')
      setExpenseAmount('')
      setExpenseNote('')
      await loadReport(projectId, from, to)
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingExpense(false)
    }
  }

  async function handleDeleteExpense(expenseId) {
    if (!window.confirm('Hapus biaya ini?')) return
    setError('')
    try {
      await deleteProjectExpense(projectId, expenseId)
      await loadReport(projectId, from, to)
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleCreateInvoice(e) {
    e.preventDefault()
    if (!projectId || !report) return
    setSavingInvoice(true)
    setError('')
    try {
      await createProjectInvoice(projectId, {
        label: invoiceLabel || `Rekap ${report.project.code} ${new Date().toISOString().slice(0, 10)}`,
        period_from: from,
        period_to: to,
        total_amount: report.net_total ?? report.grand_total,
        currency: report.project.currency || 'IDR',
        status: 'unpaid',
      })
      setInvoiceLabel('')
      await loadReport(projectId, from, to)
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingInvoice(false)
    }
  }

  async function handleInvoiceStatus(invoiceId, status) {
    setError('')
    try {
      await patchProjectInvoice(projectId, invoiceId, status)
      await loadReport(projectId, from, to)
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleDeleteInvoice(invoiceId) {
    if (!window.confirm('Hapus rekap/invoice ini?')) return
    setError('')
    try {
      await deleteProjectInvoice(projectId, invoiceId)
      await loadReport(projectId, from, to)
    } catch (err) {
      setError(err.message)
    }
  }

  function handleExportCSV() {
    if (!report) return
    const headers = [
      'Session ID',
      'Mulai',
      'Selesai',
      'Durasi (detik)',
      'Alasan Tutup',
      'Tarif Snapshot',
      'Nominal',
      'Ketikan',
      'Klik Mouse',
      'Perubahan File',
      'Commit',
      'Catatan',
    ]
    const rows = (report.sessions || []).map((s) => [
      s.id,
      s.started_at,
      s.ended_at || '',
      s.active_seconds,
      s.end_reason,
      s.hourly_rate_snapshot,
      Math.round(s.earned_amount),
      s.keystroke_count,
      s.mouse_clicks_count,
      s.file_changes_count,
      s.git_commits_count,
      `"${(s.closing_note || '').replace(/"/g, '""')}"`,
    ])
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `laporan-${report.project.code}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const currency = report?.project?.currency || 'IDR'

  return (
    <section className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Project Earnings Report</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Rekap sesi kerja, bonus milestone, dan total pendapatan per project.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-sm print:hidden">
          <button
            type="button"
            disabled={!report}
            onClick={handleExportCSV}
            className="border border-neutral-300 px-3 py-1 disabled:opacity-50"
          >
            Export CSV
          </button>
          <button
            type="button"
            disabled={!report}
            onClick={() => window.print()}
            className="border border-neutral-900 bg-neutral-900 px-3 py-1 text-white disabled:opacity-50"
          >
            Print / PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 border border-neutral-300 p-4 sm:grid-cols-3 print:hidden">
        <div>
          <label htmlFor="rep-project" className="block text-sm">Project</label>
          <select
            id="rep-project"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
          >
            {projects.length === 0 ? (
              <option value="">(Belum ada project)</option>
            ) : (
              projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} - {p.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label htmlFor="rep-from" className="block text-sm">Dari Tanggal</label>
          <input
            id="rep-from"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="rep-to" className="block text-sm">Sampai Tanggal</label>
          <input
            id="rep-to"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      {loading ? (
        <p className="text-sm text-neutral-600">Memuat...</p>
      ) : !report ? (
        <p className="text-sm text-neutral-600">Belum ada data laporan.</p>
      ) : (
        <div className="space-y-8">
          <div className="space-y-3 border border-neutral-300 p-4 text-sm">
            <div>
              <span className="font-semibold">
                {report.project.code} - {report.project.name}
              </span>{' '}
              <span className="text-neutral-600">
                | Karyawan: {report.employee_name || '-'}
              </span>
            </div>
            <div className="flex flex-wrap gap-6">
              <div>
                <span className="block text-xs text-neutral-600">Total Jam Aktif</span>
                <span className="font-semibold">{formatDuration(report.total_active_seconds)}</span>
              </div>
              <div>
                <span className="block text-xs text-neutral-600">Subtotal Kerja</span>
                <span className="font-semibold">{formatMoney(report.subtotal, currency)}</span>
              </div>
              <div>
                <span className="block text-xs text-neutral-600">Bonus Milestone</span>
                <span className="font-semibold">{formatMoney(report.bonus_total, currency)}</span>
              </div>
              <div>
                <span className="block text-xs text-neutral-600">Biaya / Expense</span>
                <span className="font-semibold">{formatMoney(report.expense_total || 0, currency)}</span>
              </div>
              <div>
                <span className="block text-xs text-neutral-600">Pendapatan Bersih</span>
                <span className="font-semibold">{formatMoney(report.net_total ?? report.grand_total, currency)}</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold">Riwayat Sesi ({report.sessions.length})</h2>
            {report.sessions.length === 0 ? (
              <p className="border border-neutral-300 p-4 text-sm text-neutral-600">
                Belum ada sesi selesai di periode ini.
              </p>
            ) : (
              <ul className="divide-y divide-neutral-300 border border-neutral-300">
                {report.sessions.map((s) => (
                  <li key={s.id} className="space-y-1 p-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        {new Date(s.started_at).toLocaleString('id-ID')} ({formatDuration(s.active_seconds)})
                      </span>
                      <span className="font-mono font-semibold">
                        {formatMoney(s.earned_amount, currency)}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-600">
                      Tutup: {s.end_reason} | Tarif: {formatMoney(s.hourly_rate_snapshot, currency)}/jam |{' '}
                      {s.file_changes_count} file, {s.git_commits_count} commit, {s.keystroke_count} ketikan, {s.mouse_clicks_count} klik
                    </p>
                    {s.closing_note && (
                      <p className="text-neutral-700">Catatan: {s.closing_note}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold">Bonus Milestone ({report.bonuses.length})</h2>

            <form onSubmit={handleAddBonus} className="grid grid-cols-1 gap-3 border border-neutral-300 p-4 sm:grid-cols-4 print:hidden">
              <input
                type="text"
                required
                placeholder="Judul bonus (misal: Deploy v1)"
                value={bonusTitle}
                onChange={(e) => setBonusTitle(e.target.value)}
                className="border border-neutral-300 px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                type="number"
                min="1"
                required
                placeholder="Nominal"
                value={bonusAmount}
                onChange={(e) => setBonusAmount(e.target.value)}
                className="border border-neutral-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={savingBonus}
                className="border border-neutral-900 bg-neutral-900 px-3 py-2 text-sm text-white disabled:opacity-50"
              >
                {savingBonus ? 'Menyimpan...' : 'Tambah Bonus'}
              </button>
              <input
                type="text"
                placeholder="Catatan singkat (opsional)"
                value={bonusNote}
                onChange={(e) => setBonusNote(e.target.value)}
                className="border border-neutral-300 px-3 py-2 text-sm sm:col-span-4"
              />
            </form>

            {report.bonuses.length === 0 ? (
              <p className="border border-neutral-300 p-4 text-sm text-neutral-600">
                Belum ada bonus milestone.
              </p>
            ) : (
              <ul className="divide-y divide-neutral-300 border border-neutral-300">
                {report.bonuses.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                    <div>
                      <span className="font-semibold">{b.title}</span>{' '}
                      <span className="text-neutral-600">
                        ({new Date(b.awarded_at).toLocaleDateString('id-ID')})
                      </span>
                      {b.note && <p className="text-xs text-neutral-600">{b.note}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold">
                        {formatMoney(b.amount, b.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteBonus(b.id)}
                        className="border border-neutral-300 px-2 py-1 text-xs text-red-700 print:hidden"
                      >
                        Hapus
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-3">
            <h2 className="text-sm font-semibold">Biaya / Expense ({(report.expenses || []).length})</h2>

            <form onSubmit={handleAddExpense} className="grid grid-cols-1 gap-3 border border-neutral-300 p-4 sm:grid-cols-4 print:hidden">
              <input
                type="text"
                required
                placeholder="Judul biaya (misal: VPS / Domain)"
                value={expenseTitle}
                onChange={(e) => setExpenseTitle(e.target.value)}
                className="border border-neutral-300 px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                type="number"
                min="1"
                required
                placeholder="Nominal"
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                className="border border-neutral-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={savingExpense}
                className="border border-neutral-900 bg-neutral-900 px-3 py-2 text-sm text-white disabled:opacity-50"
              >
                {savingExpense ? 'Menyimpan...' : 'Tambah Biaya'}
              </button>
              <input
                type="text"
                placeholder="Catatan singkat (opsional)"
                value={expenseNote}
                onChange={(e) => setExpenseNote(e.target.value)}
                className="border border-neutral-300 px-3 py-2 text-sm sm:col-span-4"
              />
            </form>

            {(report.expenses || []).length === 0 ? (
              <p className="border border-neutral-300 p-4 text-sm text-neutral-600">
                Belum ada biaya project.
              </p>
            ) : (
              <ul className="divide-y divide-neutral-300 border border-neutral-300">
                {(report.expenses || []).map((ex) => (
                  <li key={ex.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                    <div>
                      <span className="font-semibold">{ex.title}</span>{' '}
                      <span className="text-neutral-600">
                        ({new Date(ex.incurred_at).toLocaleDateString('id-ID')})
                      </span>
                      {ex.note && <p className="text-xs text-neutral-600">{ex.note}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold">
                        -{formatMoney(ex.amount, ex.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(ex.id)}
                        className="border border-neutral-300 px-2 py-1 text-xs text-red-700 print:hidden"
                      >
                        Hapus
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold">Status Rekap / Invoice ({(report.invoices || []).length})</h2>

            <form onSubmit={handleCreateInvoice} className="flex flex-col gap-3 border border-neutral-300 p-4 sm:flex-row print:hidden">
              <input
                type="text"
                placeholder="Label rekap (misal: Termin 1 / Desember 2026)"
                value={invoiceLabel}
                onChange={(e) => setInvoiceLabel(e.target.value)}
                className="flex-1 border border-neutral-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={savingInvoice}
                className="border border-neutral-900 bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                {savingInvoice ? 'Menyimpan...' : 'Simpan Rekap / Invoice'}
              </button>
            </form>

            {(report.invoices || []).length === 0 ? (
              <p className="border border-neutral-300 p-4 text-sm text-neutral-600">
                Belum ada rekap/invoice tersimpan.
              </p>
            ) : (
              <ul className="divide-y divide-neutral-300 border border-neutral-300">
                {(report.invoices || []).map((inv) => (
                  <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                    <div>
                      <span className="font-semibold">{inv.label}</span>{' '}
                      <span className="text-xs text-neutral-600">
                        ({inv.period_from || 'awal'} s/d {inv.period_to || 'sekarang'})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold">
                        {formatMoney(inv.total_amount, inv.currency)}
                      </span>
                      <select
                        value={inv.status}
                        onChange={(e) => handleInvoiceStatus(inv.id, e.target.value)}
                        className="border border-neutral-300 px-2 py-1 text-xs"
                      >
                        <option value="unpaid">unpaid</option>
                        <option value="paid">paid</option>
                        <option value="locked">locked</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleDeleteInvoice(inv.id)}
                        className="border border-neutral-300 px-2 py-1 text-xs text-red-700 print:hidden"
                      >
                        Hapus
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
