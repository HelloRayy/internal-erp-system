import { useEffect, useState } from 'react'
import {
  createProjectBonus,
  deleteProjectBonus,
  getProjectReport,
  listProjects,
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
                <span className="block text-xs text-neutral-600">Grand Total</span>
                <span className="font-semibold">{formatMoney(report.grand_total, currency)}</span>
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
        </div>
      )}
    </section>
  )
}
