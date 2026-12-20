import { useEffect, useState } from 'react'
import {
  createManualSession,
  getProfitability,
  getWeeklyTimesheet,
  listProjects,
} from '../api'
import { formatMoney } from '../lib/format'

function mondayOf(date = new Date()) {
  const d = new Date(date)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1)
  d.setDate(diff)
  return d.toISOString().slice(0, 10)
}

function addDays(isoDate, delta) {
  const d = new Date(`${isoDate}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}

function fmtHours(sec) {
  if (!sec) return '–'
  return `${(sec / 3600).toFixed(1)}h`
}

export default function TimesheetPage({ weekParam = '', onWeekChange }) {
  const [weekStart, setWeekStart] = useState(() => weekParam || mondayOf())
  const [timesheet, setTimesheet] = useState(null)
  const [profitability, setProfitability] = useState(null)
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [manualOpen, setManualOpen] = useState(false)
  const [manualForm, setManualForm] = useState({
    project_id: '',
    started_at: `${new Date().toISOString().slice(0, 10)} 09:00`,
    duration_minutes: 60,
    closing_note: '',
  })
  const [saving, setSaving] = useState(false)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [tsRes, profRes, projRes] = await Promise.all([
        getWeeklyTimesheet(weekStart),
        getProfitability('active'),
        listProjects('active'),
      ])
      setTimesheet(tsRes)
      setProfitability(profRes)
      const activeProjs = projRes.projects || []
      setProjects(activeProjs)
      if (!manualForm.project_id && activeProjs.length > 0) {
        setManualForm((f) => ({ ...f, project_id: String(activeProjs[0].id) }))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (weekParam && weekParam !== weekStart) {
      setWeekStart(weekParam)
    }
  }, [weekParam])

  function changeWeek(nextWeek) {
    setWeekStart(nextWeek)
    onWeekChange?.(nextWeek)
  }

  useEffect(() => {
    load()
  }, [weekStart])

  async function handleSaveManual(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await createManualSession({
        project_id: Number(manualForm.project_id),
        started_at: manualForm.started_at,
        duration_minutes: Number(manualForm.duration_minutes),
        closing_note: manualForm.closing_note,
      })
      setManualOpen(false)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const todayISO = new Date().toISOString().slice(0, 10)
  const profSummary = profitability?.summary || {}
  const profItems = profitability?.projects || []

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12px] text-red-700">
          {error}
        </div>
      )}

      {/* Weekly Timesheet */}
      <section className="overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--taste-line)] px-5 py-3.5">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-[14px] font-semibold text-[var(--taste-ink)]">
              Weekly Timesheet
            </h1>
            {timesheet && (
              <span className="text-[12px] text-[var(--taste-ink-soft)] tabular-nums">
                <strong className="font-semibold text-[var(--taste-ink)]">
                  {(timesheet.grand_total_seconds / 3600).toFixed(1)}h
                </strong>{' '}
                · {formatMoney(timesheet.grand_total_earned)}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => changeWeek(mondayOf())}
              className="rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--taste-ink)] hover:bg-[#ebebeb]"
            >
              Today
            </button>
            <div className="inline-flex items-center overflow-hidden rounded-[8px] border border-[var(--taste-line)]">
              <button
                type="button"
                onClick={() => changeWeek(addDays(weekStart, -7))}
                className="px-2.5 py-1 text-[12px] font-medium text-[var(--taste-ink-soft)] hover:bg-[var(--taste-surface)]"
              >
                &larr;
              </button>
              <span className="border-x border-[var(--taste-line)] px-3 py-1 text-[12px] font-medium tabular-nums">
                {timesheet ? `${timesheet.week_start} – ${timesheet.week_end}` : weekStart}
              </span>
              <button
                type="button"
                onClick={() => changeWeek(addDays(weekStart, 7))}
                className="px-2.5 py-1 text-[12px] font-medium text-[var(--taste-ink-soft)] hover:bg-[var(--taste-surface)]"
              >
                &rarr;
              </button>
            </div>
            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="rounded-[8px] bg-[var(--taste-blue)] px-3 py-1 text-[12px] font-medium text-white hover:bg-[var(--taste-blue-hover)]"
            >
              + Log time
            </button>
          </div>
        </div>

        {loading || !timesheet ? (
          <div className="p-6 text-[13px] text-[var(--taste-ink-soft)]">Memuat timesheet...</div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[680px]">
              <div className="grid grid-cols-[180px_repeat(7,1fr)_96px] border-b border-[var(--taste-line)] bg-[var(--taste-surface)] text-[11px] font-medium text-[var(--taste-ink-soft)]">
                <div className="px-4 py-2.5">Project</div>
                {timesheet.dates.map((d) => {
                  const isToday = d === todayISO
                  const label = new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', {
                    weekday: 'short',
                    timeZone: 'UTC',
                  })
                  return (
                    <div
                      key={d}
                      className={`border-l border-[var(--taste-line)] py-2 text-center ${
                        isToday ? 'bg-[#f8faff] font-semibold text-[var(--taste-blue)]' : ''
                      }`}
                    >
                      <div>{label}</div>
                      <div className="text-[10px] opacity-75">{d.slice(8)}</div>
                    </div>
                  )
                })}
                <div className="border-l border-[var(--taste-line)] px-3 py-2.5 text-right">
                  Total
                </div>
              </div>

              {timesheet.projects.length === 0 ? (
                <div className="p-6 text-[13px] text-[var(--taste-ink-soft)]">
                  Belum ada jam kerja tercatat di minggu ini.
                </div>
              ) : (
                timesheet.projects.map((row) => (
                  <div
                    key={row.project_id}
                    className="grid grid-cols-[180px_repeat(7,1fr)_96px] items-center border-b border-[var(--taste-line)] text-[12px] tabular-nums"
                  >
                    <div className="flex items-center gap-2 px-4 py-2.5 font-medium text-[var(--taste-ink)]">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: row.project_color || '#2563eb' }}
                      />
                      <span className="truncate">{row.project_code}</span>
                    </div>
                    {row.days.map((day) => (
                      <div
                        key={day.date}
                        className={`border-l border-[var(--taste-line)] py-2.5 text-center ${
                          day.date === todayISO ? 'bg-[#f8faff]' : ''
                        } ${day.active_seconds ? 'font-medium text-[var(--taste-ink)]' : 'text-[var(--taste-ink-muted)]'}`}
                      >
                        {fmtHours(day.active_seconds)}
                      </div>
                    ))}
                    <div className="border-l border-[var(--taste-line)] px-3 py-2 text-right font-semibold text-[var(--taste-ink)]">
                      {(row.total_seconds / 3600).toFixed(1)}h
                    </div>
                  </div>
                ))
              )}

              <div className="grid grid-cols-[180px_repeat(7,1fr)_96px] items-center bg-[var(--taste-surface)] text-[12px] font-semibold tabular-nums">
                <div className="px-4 py-2.5">Daily Total</div>
                {timesheet.daily_totals.map((d) => {
                  const pct = Math.min(100, Math.round((d.active_seconds / (8 * 3600)) * 100))
                  return (
                    <div
                      key={d.date}
                      className={`flex flex-col items-center border-l border-[var(--taste-line)] py-2 ${
                        d.date === todayISO ? 'bg-[#f8faff]' : ''
                      }`}
                    >
                      <span>{fmtHours(d.active_seconds)}</span>
                      <div className="mt-1 h-[3px] w-8 overflow-hidden rounded-full bg-[var(--taste-line)]">
                        <div
                          className="h-full rounded-full bg-[var(--taste-blue)]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
                <div className="border-l border-[var(--taste-line)] px-3 py-2.5 text-right text-[var(--taste-blue)]">
                  {(timesheet.grand_total_seconds / 3600).toFixed(1)}h
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Profitability & Burn-Rate Alerts */}
      <section className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-4">
            <div className="text-[11px] font-medium text-[var(--taste-ink-soft)]">
              Net Profit (Active)
            </div>
            <div className="mt-1 text-[22px] font-semibold tracking-[-0.02em] text-[var(--taste-ink)] tabular-nums">
              {formatMoney(profSummary.total_net_profit || 0)}
            </div>
          </div>
          <div className="rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-4">
            <div className="text-[11px] font-medium text-[var(--taste-ink-soft)]">
              Total Revenue (Active)
            </div>
            <div className="mt-1 text-[22px] font-semibold tracking-[-0.02em] text-[var(--taste-green)] tabular-nums">
              {formatMoney(profSummary.total_revenue || 0)}
            </div>
          </div>
          <div className="rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-4">
            <div className="text-[11px] font-medium text-[var(--taste-ink-soft)]">
              Burn-Rate Alerts
            </div>
            <div className="mt-1 text-[22px] font-semibold tracking-[-0.02em] text-[var(--taste-orange)] tabular-nums">
              {profSummary.alert_count || 0} Projects
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
          <div className="hidden grid-cols-[1.4fr_120px_80px_140px_96px] gap-3 border-b border-[var(--taste-line)] bg-[var(--taste-surface)] px-4 py-2.5 text-[11px] font-medium text-[var(--taste-ink-muted)] sm:grid">
            <div>Project</div>
            <div>Effective Rate</div>
            <div>Margin</div>
            <div>Budget Burn</div>
            <div>Alert</div>
          </div>
          {profItems.map((p) => {
            const barColor =
              p.burn_alert === 'over'
                ? '#ef4444'
                : p.burn_alert === 'warning'
                ? '#f97316'
                : '#16a34a'
            const badgeClass =
              p.burn_alert === 'over'
                ? 'bg-red-100 text-red-800'
                : p.burn_alert === 'warning'
                ? 'bg-orange-100 text-orange-800'
                : 'bg-[var(--taste-green-bg)] text-[#166534]'
            return (
              <div
                key={p.project_id}
                className="grid grid-cols-1 items-center gap-3 border-b border-[var(--taste-line)] px-4 py-3 text-[13px] last:border-b-0 sm:grid-cols-[1.4fr_120px_80px_140px_96px]"
              >
                <div>
                  <div className="font-medium text-[var(--taste-ink)]">
                    {p.code} · {p.name}
                  </div>
                  <div className="text-[11px] text-[var(--taste-ink-soft)]">
                    {p.contract_type} · {p.used_hours.toFixed(1)}h
                    {p.budget_hours > 0 ? ` / ${p.budget_hours}h` : ''}
                  </div>
                </div>
                <div className="font-medium tabular-nums">
                  {formatMoney(p.effective_hourly_rate, p.currency)}/j
                </div>
                <div className="font-medium tabular-nums">{p.profit_margin_pct.toFixed(0)}%</div>
                <div>
                  <div className="text-[11px] font-medium tabular-nums">
                    {p.budget_hours > 0 ? `${p.budget_used_pct.toFixed(0)}% used` : 'No cap'}
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--taste-surface)]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, p.budget_used_pct || 0)}%`,
                        backgroundColor: barColor,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <span
                    className={`inline-flex rounded-[6px] px-2 py-0.5 text-[11px] font-medium uppercase ${badgeClass}`}
                  >
                    {p.burn_alert}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Manual Session Modal */}
      {manualOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/25 p-4 backdrop-blur-[1px]"
        >
          <form
            onSubmit={handleSaveManual}
            className="w-full max-w-[440px] rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-5 shadow-lg"
          >
            <h2 className="mb-3.5 text-[15px] font-semibold text-[var(--taste-ink)]">
              Log Manual Session
            </h2>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--taste-ink-soft)]">
                  Project
                </label>
                <select
                  required
                  value={manualForm.project_id}
                  onChange={(e) => setManualForm({ ...manualForm, project_id: e.target.value })}
                  className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1.5 text-[13px]"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--taste-ink-soft)]">
                    Start Time (YYYY-MM-DD HH:MM)
                  </label>
                  <input
                    required
                    value={manualForm.started_at}
                    onChange={(e) => setManualForm({ ...manualForm, started_at: e.target.value })}
                    className="w-full rounded-[8px] border border-[var(--taste-line)] px-2.5 py-1.5 text-[13px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--taste-ink-soft)]">
                    Duration (Minutes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={manualForm.duration_minutes}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, duration_minutes: e.target.value })
                    }
                    className="w-full rounded-[8px] border border-[var(--taste-line)] px-2.5 py-1.5 text-[13px]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--taste-ink-soft)]">
                  Closing Note
                </label>
                <textarea
                  rows={2}
                  value={manualForm.closing_note}
                  onChange={(e) => setManualForm({ ...manualForm, closing_note: e.target.value })}
                  className="w-full rounded-[8px] border border-[var(--taste-line)] p-2.5 text-[13px]"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2 border-t border-[var(--taste-line)] pt-3.5">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="rounded-[8px] border border-[var(--taste-line)] px-3 py-1.5 text-[12px] font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-[8px] bg-[var(--taste-blue)] px-3.5 py-1.5 text-[12px] font-medium text-white disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Save Session'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
