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
import AlertDialog from '../components/AlertDialog'
import KpiStrip from '../components/KpiStrip'
import { formatMoney, formatShortDuration } from '../lib/format'

const SUB_TABS = [
  { id: 'sessions', label: 'Riwayat Sesi' },
  { id: 'bonuses', label: 'Bonus Milestone' },
  { id: 'expenses', label: 'Biaya / Expense' },
  { id: 'invoices', label: 'Status Invoice' },
]

export default function ReportsPage() {
  const [projects, setProjects] = useState([])
  const [projectId, setProjectId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [subTab, setSubTab] = useState('sessions')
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
  const [confirmTarget, setConfirmTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [calcDur, setCalcDur] = useState('sum')
  const [calcEarned, setCalcEarned] = useState('sum')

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

  function handleDeleteBonus(bonusId) {
    setConfirmTarget({
      type: 'bonus',
      id: bonusId,
      title: 'Hapus bonus milestone?',
      description: 'Bonus milestone ini akan dihapus dari perhitungan total project.',
    })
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

  function handleDeleteExpense(expenseId) {
    setConfirmTarget({
      type: 'expense',
      id: expenseId,
      title: 'Hapus biaya / expense?',
      description: 'Catatan biaya ini akan dihapus dari rekap pengeluaran project.',
    })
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

  function handleDeleteInvoice(invoiceId) {
    setConfirmTarget({
      type: 'invoice',
      id: invoiceId,
      title: 'Hapus rekap / invoice?',
      description: 'Rekap atau invoice ini akan dihapus dari daftar tagihan project.',
    })
  }

  async function confirmDeleteTarget() {
    if (!confirmTarget) return
    setDeleting(true)
    setError('')
    try {
      if (confirmTarget.type === 'bonus') {
        await deleteProjectBonus(projectId, confirmTarget.id)
      } else if (confirmTarget.type === 'expense') {
        await deleteProjectExpense(projectId, confirmTarget.id)
      } else if (confirmTarget.type === 'invoice') {
        await deleteProjectInvoice(projectId, confirmTarget.id)
      }
      setConfirmTarget(null)
      await loadReport(projectId, from, to)
    } catch (err) {
      setError(err.message)
      setConfirmTarget(null)
    } finally {
      setDeleting(false)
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
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--taste-ink)]">
            Project Reports
          </h1>
          <p className="mt-0.5 text-[12px] text-[var(--taste-ink-soft)]">
            Rekap sesi kerja, bonus milestone, biaya, dan status invoice per project.
          </p>
        </div>

        <div className="flex gap-2 print:hidden">
          <button
            type="button"
            disabled={!report}
            onClick={handleExportCSV}
            className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-1.5 text-[12px] font-medium text-[var(--taste-ink)] hover:bg-[var(--taste-surface)] disabled:opacity-40"
          >
            Export CSV
          </button>
          <button
            type="button"
            disabled={!report}
            onClick={() => window.print()}
            className="rounded-[8px] bg-[var(--taste-blue)] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] disabled:opacity-40"
          >
            Print / PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-3.5 sm:grid-cols-3 print:hidden">
        <div>
          <label htmlFor="rep-project" className="block text-[11px] font-medium text-[var(--taste-ink-muted)]">
            Project
          </label>
          <select
            id="rep-project"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="mt-1 w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1.5 text-[13px] outline-none focus:border-[var(--taste-blue)]"
          >
            {projects.length === 0 ? (
              <option value="">(Belum ada project)</option>
            ) : (
              projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label htmlFor="rep-from" className="block text-[11px] font-medium text-[var(--taste-ink-muted)]">
            Dari tanggal
          </label>
          <input
            id="rep-from"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="mt-1 w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1.5 text-[13px] outline-none focus:border-[var(--taste-blue)]"
          />
        </div>

        <div>
          <label htmlFor="rep-to" className="block text-[11px] font-medium text-[var(--taste-ink-muted)]">
            Sampai tanggal
          </label>
          <input
            id="rep-to"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="mt-1 w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1.5 text-[13px] outline-none focus:border-[var(--taste-blue)]"
          />
        </div>
      </div>

      {error && <p role="alert" className="text-[13px] text-[#b91c1c]">{error}</p>}

      {loading ? (
        <p className="text-[13px] text-[var(--taste-ink-soft)]">Memuat...</p>
      ) : !report ? (
        <div className="rounded-[12px] border border-[var(--taste-line)] p-6 text-[13px] text-[var(--taste-ink-soft)]">
          Belum ada data laporan.
        </div>
      ) : (
        <div className="space-y-5">
          <KpiStrip
            items={[
              {
                label: 'Jam aktif',
                value: formatShortDuration(report.total_active_seconds),
                hint: `${report.sessions.length} sesi selesai`,
              },
              {
                label: 'Subtotal kerja',
                value: formatMoney(report.subtotal, currency),
                hint: 'Berdasarkan tarif snapshot',
              },
              {
                label: 'Bonus / Biaya',
                value: `+${formatMoney(report.bonus_total, currency)}`,
                hint: `-${formatMoney(report.expense_total || 0, currency)} biaya`,
              },
              {
                label: 'Pendapatan bersih',
                value: formatMoney(report.net_total ?? report.grand_total, currency),
                hint: 'Subtotal + bonus - biaya',
                tone: 'green',
              },
            ]}
          />

          <div className="flex items-center justify-between border-b border-[var(--taste-line)] print:hidden">
            <div className="flex gap-5 overflow-x-auto" role="tablist">
              {SUB_TABS.map((t) => {
                const active = subTab === t.id
                const counts = {
                  sessions: report.sessions.length,
                  bonuses: report.bonuses.length,
                  expenses: (report.expenses || []).length,
                  invoices: (report.invoices || []).length,
                }
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSubTab(t.id)}
                    className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 text-[13px] font-medium transition-colors ${
                      active
                        ? 'border-[var(--taste-ink)] text-[var(--taste-ink)]'
                        : 'border-transparent text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]'
                    }`}
                  >
                    <span>{t.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                        active
                          ? 'bg-[var(--taste-ink)] text-white'
                          : 'bg-[var(--taste-surface)] text-[var(--taste-ink-muted)]'
                      }`}
                    >
                      {counts[t.id]}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {subTab === 'sessions' && (
            report.sessions.length === 0 ? (
              <div className="rounded-[12px] border border-[var(--taste-line)] p-5 text-[13px] text-[var(--taste-ink-soft)]">
                Belum ada sesi selesai di periode ini.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
                <table className="w-full min-w-[700px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--taste-line)] bg-[var(--taste-surface)]/60 text-[11px] font-medium text-[var(--taste-ink-soft)]">
                      <th className="w-10 px-3 py-2.5 text-center">#</th>
                      <th className="px-3 py-2.5">Mulai & Catatan</th>
                      <th className="px-3 py-2.5">Durasi</th>
                      <th className="px-3 py-2.5">Alasan</th>
                      <th className="px-3 py-2.5">Tarif</th>
                      <th className="px-3 py-2.5">Aktivitas</th>
                      <th className="px-3 py-2.5 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--taste-line)]">
                    {report.sessions.map((s, idx) => (
                      <tr key={s.id} className="transition-colors hover:bg-[var(--taste-surface)]/50">
                        <td className="px-3 py-2.5 text-center text-[11px] text-[var(--taste-ink-muted)] tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-[var(--taste-ink)] tabular-nums">
                            {new Date(s.started_at).toLocaleString('id-ID')}
                          </p>
                          {s.closing_note && (
                            <p className="mt-0.5 max-w-[300px] truncate text-[11px] text-[var(--taste-ink-soft)]">
                              {s.closing_note}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[var(--taste-ink)] tabular-nums">
                          {formatShortDuration(s.active_seconds)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="rounded-full bg-[var(--taste-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--taste-ink-soft)]">
                            {s.end_reason}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-[12px] text-[var(--taste-ink-soft)] tabular-nums">
                          {formatMoney(s.hourly_rate_snapshot, currency)}/j
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-[var(--taste-ink-muted)] tabular-nums">
                          {s.file_changes_count} file · {s.git_commits_count} commit · {s.keystroke_count} ketik
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-[var(--taste-ink)] tabular-nums">
                          {formatMoney(s.earned_amount, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[var(--taste-line)] bg-[var(--taste-surface)]/50 text-[12px]">
                      <td className="px-3 py-2" colSpan={2}>
                        <span className="text-[11px] font-medium text-[var(--taste-ink-muted)]">
                          Calculate · {report.sessions.length} sesi
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label="Hitung durasi"
                            value={calcDur}
                            onChange={(e) => setCalcDur(e.target.value)}
                            className="rounded border border-[var(--taste-line)] bg-white px-1.5 py-0.5 text-[11px] text-[var(--taste-ink-soft)]"
                          >
                            <option value="sum">Sum</option>
                            <option value="avg">Avg</option>
                            <option value="none">Off</option>
                          </select>
                          <span className="font-semibold text-[var(--taste-ink)] tabular-nums">
                            {calcDur === 'none'
                              ? '—'
                              : calcDur === 'avg'
                                ? formatShortDuration(Math.round(report.total_active_seconds / report.sessions.length))
                                : formatShortDuration(report.total_active_seconds)}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2" colSpan={3} />
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <select
                            aria-label="Hitung nominal"
                            value={calcEarned}
                            onChange={(e) => setCalcEarned(e.target.value)}
                            className="rounded border border-[var(--taste-line)] bg-white px-1.5 py-0.5 text-[11px] text-[var(--taste-ink-soft)]"
                          >
                            <option value="sum">Sum</option>
                            <option value="avg">Avg</option>
                            <option value="none">Off</option>
                          </select>
                          <span className="font-semibold text-[var(--taste-ink)] tabular-nums">
                            {calcEarned === 'none'
                              ? '—'
                              : calcEarned === 'avg'
                                ? formatMoney(report.subtotal / report.sessions.length, currency)
                                : formatMoney(report.subtotal, currency)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )
          )}

          {subTab === 'bonuses' && (
            <div className="space-y-3">
              <form onSubmit={handleAddBonus} className="grid grid-cols-1 gap-2 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-3.5 sm:grid-cols-4 print:hidden">
                <input
                  type="text"
                  required
                  placeholder="Judul bonus (misal: Deploy v1)"
                  value={bonusTitle}
                  onChange={(e) => setBonusTitle(e.target.value)}
                  className="rounded-[8px] border border-[var(--taste-line)] px-3 py-1.5 text-[13px] outline-none focus:border-[var(--taste-blue)] sm:col-span-2"
                />
                <input
                  type="number"
                  min="1"
                  required
                  placeholder="Nominal"
                  value={bonusAmount}
                  onChange={(e) => setBonusAmount(e.target.value)}
                  className="rounded-[8px] border border-[var(--taste-line)] px-3 py-1.5 text-[13px] tabular-nums outline-none focus:border-[var(--taste-blue)]"
                />
                <button
                  type="submit"
                  disabled={savingBonus}
                  className="rounded-[8px] bg-[var(--taste-blue)] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] disabled:opacity-50"
                >
                  {savingBonus ? 'Menyimpan...' : '+ Tambah Bonus'}
                </button>
                <input
                  type="text"
                  placeholder="Catatan singkat (opsional)"
                  value={bonusNote}
                  onChange={(e) => setBonusNote(e.target.value)}
                  className="rounded-[8px] border border-[var(--taste-line)] px-3 py-1.5 text-[12px] outline-none focus:border-[var(--taste-blue)] sm:col-span-4"
                />
              </form>

              {report.bonuses.length === 0 ? (
                <div className="rounded-[12px] border border-[var(--taste-line)] p-5 text-[13px] text-[var(--taste-ink-soft)]">
                  Belum ada bonus milestone.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--taste-line)] overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
                  {report.bonuses.map((b) => (
                    <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]">
                      <div>
                        <span className="font-medium text-[var(--taste-ink)]">{b.title}</span>{' '}
                        <span className="text-[12px] text-[var(--taste-ink-muted)]">
                          ({new Date(b.awarded_at).toLocaleDateString('id-ID')})
                        </span>
                        {b.note && <p className="text-[12px] text-[var(--taste-ink-soft)]">{b.note}</p>}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-[var(--taste-ink)] tabular-nums">
                          {formatMoney(b.amount, b.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteBonus(b.id)}
                          className="rounded-[6px] border border-[var(--taste-line)] px-2 py-1 text-[11px] font-medium text-[#b91c1c] hover:bg-[#fee2e2] print:hidden"
                        >
                          Hapus
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {subTab === 'expenses' && (
            <div className="space-y-3">
              <form onSubmit={handleAddExpense} className="grid grid-cols-1 gap-2 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-3.5 sm:grid-cols-4 print:hidden">
                <input
                  type="text"
                  required
                  placeholder="Judul biaya (misal: VPS / Domain)"
                  value={expenseTitle}
                  onChange={(e) => setExpenseTitle(e.target.value)}
                  className="rounded-[8px] border border-[var(--taste-line)] px-3 py-1.5 text-[13px] outline-none focus:border-[var(--taste-blue)] sm:col-span-2"
                />
                <input
                  type="number"
                  min="1"
                  required
                  placeholder="Nominal"
                  value={expenseAmount}
                  onChange={(e) => setExpenseAmount(e.target.value)}
                  className="rounded-[8px] border border-[var(--taste-line)] px-3 py-1.5 text-[13px] tabular-nums outline-none focus:border-[var(--taste-blue)]"
                />
                <button
                  type="submit"
                  disabled={savingExpense}
                  className="rounded-[8px] bg-[var(--taste-blue)] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] disabled:opacity-50"
                >
                  {savingExpense ? 'Menyimpan...' : '+ Tambah Biaya'}
                </button>
                <input
                  type="text"
                  placeholder="Catatan singkat (opsional)"
                  value={expenseNote}
                  onChange={(e) => setExpenseNote(e.target.value)}
                  className="rounded-[8px] border border-[var(--taste-line)] px-3 py-1.5 text-[12px] outline-none focus:border-[var(--taste-blue)] sm:col-span-4"
                />
              </form>

              {(report.expenses || []).length === 0 ? (
                <div className="rounded-[12px] border border-[var(--taste-line)] p-5 text-[13px] text-[var(--taste-ink-soft)]">
                  Belum ada biaya project.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--taste-line)] overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
                  {(report.expenses || []).map((ex) => (
                    <li key={ex.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]">
                      <div>
                        <span className="font-medium text-[var(--taste-ink)]">{ex.title}</span>{' '}
                        <span className="text-[12px] text-[var(--taste-ink-muted)]">
                          ({new Date(ex.incurred_at).toLocaleDateString('id-ID')})
                        </span>
                        {ex.note && <p className="text-[12px] text-[var(--taste-ink-soft)]">{ex.note}</p>}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-[#b91c1c] tabular-nums">
                          -{formatMoney(ex.amount, ex.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(ex.id)}
                          className="rounded-[6px] border border-[var(--taste-line)] px-2 py-1 text-[11px] font-medium text-[#b91c1c] hover:bg-[#fee2e2] print:hidden"
                        >
                          Hapus
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {subTab === 'invoices' && (
            <div className="space-y-3">
              <form onSubmit={handleCreateInvoice} className="flex flex-col gap-2 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-3.5 sm:flex-row print:hidden">
                <input
                  type="text"
                  placeholder="Label rekap (misal: Termin 1 / Desember 2026)"
                  value={invoiceLabel}
                  onChange={(e) => setInvoiceLabel(e.target.value)}
                  className="flex-1 rounded-[8px] border border-[var(--taste-line)] px-3 py-1.5 text-[13px] outline-none focus:border-[var(--taste-blue)]"
                />
                <button
                  type="submit"
                  disabled={savingInvoice}
                  className="rounded-[8px] bg-[var(--taste-blue)] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] disabled:opacity-50"
                >
                  {savingInvoice ? 'Menyimpan...' : 'Simpan Rekap / Invoice'}
                </button>
              </form>

              {(report.invoices || []).length === 0 ? (
                <div className="rounded-[12px] border border-[var(--taste-line)] p-5 text-[13px] text-[var(--taste-ink-soft)]">
                  Belum ada rekap/invoice tersimpan.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--taste-line)] overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
                  {(report.invoices || []).map((inv) => (
                    <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]">
                      <div>
                        <span className="font-medium text-[var(--taste-ink)]">{inv.label}</span>{' '}
                        <span className="text-[12px] text-[var(--taste-ink-muted)]">
                          ({inv.period_from || 'awal'} s/d {inv.period_to || 'sekarang'})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--taste-ink)] tabular-nums">
                          {formatMoney(inv.total_amount, inv.currency)}
                        </span>
                        <select
                          value={inv.status}
                          onChange={(e) => handleInvoiceStatus(inv.id, e.target.value)}
                          className="rounded-[8px] border border-[var(--taste-line)] bg-white px-2 py-1 text-[12px] outline-none"
                        >
                          <option value="unpaid">unpaid</option>
                          <option value="paid">paid</option>
                          <option value="locked">locked</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleDeleteInvoice(inv.id)}
                          className="rounded-[6px] border border-[var(--taste-line)] px-2 py-1 text-[11px] font-medium text-[#b91c1c] hover:bg-[#fee2e2] print:hidden"
                        >
                          Hapus
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      <AlertDialog
        open={Boolean(confirmTarget)}
        title={confirmTarget?.title || ''}
        description={confirmTarget?.description || ''}
        confirmLabel="Hapus"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={confirmDeleteTarget}
      />
    </section>
  )
}
