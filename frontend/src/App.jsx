import { useEffect, useState } from 'react'
import {
  clockIn,
  clockOut,
  getActiveSession,
  getAuthStatus,
  getDashboardSummary,
  listProjects,
  listSchedules,
  login,
  logout,
  setupAccount,
} from './api'
import ProjectsPage from './ProjectsPage'
import SchedulePage from './SchedulePage'
import ReportsPage from './ReportsPage'

function SetupForm({ onSuccess }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const data = await setupAccount({ name, email, password })
      onSuccess(data.user)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-lg font-semibold">Setup Akun Awal</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Buat akun lokal pertama untuk masuk ke portal internal.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="setup-name" className="block text-sm">
            Nama
          </label>
          <input
            id="setup-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="setup-email" className="block text-sm">
            Email
          </label>
          <input
            id="setup-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="setup-password" className="block text-sm">
            Password (minimal 6 karakter)
          </label>
          <input
            id="setup-password"
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full border border-neutral-900 bg-neutral-900 px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          {submitting ? 'Menyimpan...' : 'Buat Akun & Masuk'}
        </button>
      </form>
    </main>
  )
}

function LoginForm({ onSuccess }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const data = await login({ email, password })
      onSuccess(data.user)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-lg font-semibold">Login</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Masuk ke Mini ERP Internal.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-sm">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="login-password" className="block text-sm">
            Password
          </label>
          <input
            id="login-password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full border border-neutral-900 bg-neutral-900 px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          {submitting ? 'Memeriksa...' : 'Masuk'}
        </button>
      </form>
    </main>
  )
}

function formatRate(amount, currency) {
  if (currency === 'USD') {
    return `$${Number(amount).toLocaleString('en-US')}/jam`
  }
  return `Rp ${Number(amount).toLocaleString('id-ID')}/jam`
}

function formatMoney(amount, currency) {
  if (currency === 'USD') {
    return `$${Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
  return `Rp ${Math.round(Number(amount)).toLocaleString('id-ID')}`
}

function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds))
  const h = String(Math.floor(sec / 3600)).padStart(2, '0')
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0')
  const s = String(sec % 60).padStart(2, '0')
  return `${h}:${m}:${s}`
}

function DashboardHome({ user, onNavigate }) {
  const [projects, setProjects] = useState([])
  const [schedules, setSchedules] = useState([])
  const [summary, setSummary] = useState(null)
  const [range, setRange] = useState('7d')
  const [activeSession, setActiveSession] = useState(null)
  const [nowMs, setNowMs] = useState(Date.now())
  const [closingNote, setClosingNote] = useState('')
  const [markDone, setMarkDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load(showSpinner = true) {
    setError('')
    if (showSpinner) setLoading(true)
    try {
      const [prjData, schData, sessData, sumData] = await Promise.all([
        listProjects('active'),
        listSchedules(),
        getActiveSession(),
        getDashboardSummary(range),
      ])
      setProjects(prjData.projects || [])
      setSchedules(schData.schedules || [])
      setActiveSession(sessData.active ? sessData.session : null)
      setSummary(sumData)
      setNowMs(Date.now())
    } catch (err) {
      setError(err.message)
    } finally {
      if (showSpinner) setLoading(false)
    }
  }

  useEffect(() => {
    load(true)
  }, [range])

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [])

  useEffect(() => {
    const poll = setInterval(() => load(false), 10000)
    return () => clearInterval(poll)
  }, [])

  async function handleClockIn(projectId, scheduleId = null, standupNote = '') {
    setError('')
    setBusy(true)
    try {
      await clockIn({
        project_id: projectId,
        schedule_id: scheduleId,
        standup_note: standupNote,
      })
      await load(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleClockOut(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await clockOut({
        closing_note: closingNote,
        mark_schedule_done: markDone,
      })
      setClosingNote('')
      setMarkDone(false)
      await load(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const liveSeconds = activeSession
    ? Math.max(0, Math.floor((nowMs - new Date(activeSession.started_at).getTime()) / 1000))
    : 0
  const liveEarned = activeSession
    ? (liveSeconds / 3600) * Number(activeSession.hourly_rate_snapshot || 0)
    : 0
  const liveIdleSeconds = activeSession
    ? Math.max(0, Math.floor((nowMs - new Date(activeSession.last_activity_at).getTime()) / 1000))
    : 0

  return (
    <section className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Dashboard</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Login aktif sebagai {user.email} ({user.role}).
          </p>
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={loading}
          className="border border-neutral-300 px-3 py-1 text-sm disabled:opacity-50"
        >
          {loading ? 'Memuat...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700">{error}</p>
      )}

      <div className="space-y-3 border border-neutral-300 p-4">
        <h2 className="text-sm font-semibold">
          Status Shift: {activeSession ? 'Active / Clocked-in' : 'Off'}
        </h2>

        {activeSession ? (
          <div className="space-y-3 text-sm">
            <div>
              <span className="font-semibold">
                {activeSession.project_code} - {activeSession.project_name}
              </span>
              {activeSession.schedule_title && (
                <span className="text-neutral-600"> | Task: {activeSession.schedule_title}</span>
              )}
            </div>

            <div className="flex flex-wrap gap-6">
              <div>
                <span className="block text-xs text-neutral-600">Durasi Berjalan</span>
                <span className="font-mono text-base font-semibold">
                  {formatDuration(liveSeconds)}
                </span>
              </div>
              <div>
                <span className="block text-xs text-neutral-600">Estimasi Pendapatan</span>
                <span className="font-mono text-base font-semibold">
                  {formatMoney(liveEarned, activeSession.currency)}
                </span>
              </div>
              <div>
                <span className="block text-xs text-neutral-600">Tarif Snapshot</span>
                <span>{formatRate(activeSession.hourly_rate_snapshot, activeSession.currency)}</span>
              </div>
              <div>
                <span className="block text-xs text-neutral-600">Idle</span>
                <span>
                  {formatDuration(liveIdleSeconds)} / {formatDuration(activeSession.idle_timeout_seconds || 600)}
                </span>
              </div>
            </div>

            <p className="text-xs text-neutral-600">
              Aktivitas tercatat: {activeSession.file_changes_count} perubahan file, {activeSession.git_commits_count} commit, {activeSession.keystroke_count} ketikan, {activeSession.mouse_clicks_count || 0} klik mouse.
            </p>

            <form onSubmit={handleClockOut} className="space-y-2 border-t border-neutral-300 pt-3">
              <div>
                <label htmlFor="closing-note" className="block text-xs text-neutral-600">
                  Catatan hasil singkat
                </label>
                <input
                  id="closing-note"
                  type="text"
                  placeholder="Ringkasan hasil sesi ini..."
                  value={closingNote}
                  onChange={(e) => setClosingNote(e.target.value)}
                  className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>

              {activeSession.schedule_id && (
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={markDone}
                    onChange={(e) => setMarkDone(e.target.checked)}
                  />
                  Tandai task terkait sebagai done
                </label>
              )}

              <button
                type="submit"
                disabled={busy}
                className="border border-neutral-900 bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                {busy ? 'Menutup...' : 'Clock-out'}
              </button>
            </form>
          </div>
        ) : (
          <p className="text-sm text-neutral-600">
            Belum ada shift aktif. Pilih Clock-in dari salah satu project atau tugas hari ini.
          </p>
        )}
      </div>

      <div className="space-y-3 border border-neutral-300 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Ringkasan Pendapatan</h2>
          <div className="flex gap-1 text-xs">
            {[
              { id: 'today', label: 'Hari Ini' },
              { id: '7d', label: '7 Hari' },
              { id: '30d', label: '30 Hari' },
              { id: 'all', label: 'Semua' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRange(item.id)}
                className={
                  range === item.id
                    ? 'border border-neutral-900 bg-neutral-900 px-2 py-1 text-white'
                    : 'border border-neutral-300 px-2 py-1'
                }
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {summary && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-6">
              <div>
                <span className="block text-xs text-neutral-600">Total Pendapatan + Bonus</span>
                <span className="font-mono text-base font-semibold">
                  {formatMoney(summary.grand_total, 'IDR')}
                </span>
              </div>
              <div>
                <span className="block text-xs text-neutral-600">Total Jam Aktif</span>
                <span className="font-mono text-base font-semibold">
                  {formatDuration(summary.total_active_seconds)}
                </span>
              </div>
              <div>
                <span className="block text-xs text-neutral-600">Sesi Selesai</span>
                <span className="font-semibold">{summary.total_sessions}</span>
              </div>
            </div>

            {summary.daily_activity?.length > 0 && (
              <div className="space-y-2 border-t border-neutral-300 pt-3">
                <p className="text-xs font-semibold text-neutral-600">Aktivitas Harian</p>
                {(() => {
                  const maxSec = Math.max(1, ...summary.daily_activity.map((d) => d.active_seconds))
                  return summary.daily_activity.map((d) => (
                    <div key={d.date} className="flex items-center gap-3 text-xs">
                      <span className="w-24 shrink-0 font-mono">{d.date}</span>
                      <div className="h-3 flex-1 bg-neutral-200">
                        <div
                          className="h-3 bg-neutral-800"
                          style={{ width: `${Math.max(4, Math.round((d.active_seconds / maxSec) * 100))}%` }}
                        />
                      </div>
                      <span className="w-20 shrink-0 text-right font-mono">
                        {formatDuration(d.active_seconds)}
                      </span>
                    </div>
                  ))
                })()}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Project Aktif ({projects.length})</h2>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="border border-neutral-300 px-2 py-1 text-xs"
          >
            Kelola Projects
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-neutral-600">Memuat...</p>
        ) : projects.length === 0 ? (
          <p className="border border-neutral-300 p-4 text-sm text-neutral-600">
            Belum ada project aktif.
          </p>
        ) : (
          <ul className="divide-y divide-neutral-300 border border-neutral-300">
            {projects.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-3 w-3 border border-neutral-300"
                      style={{ backgroundColor: p.color }}
                      aria-hidden="true"
                    />
                    <span className="font-semibold">{p.code}</span>
                    <span>{p.name}</span>
                    <span className="text-xs text-neutral-600">
                      ({formatRate(p.hourly_rate, p.currency)})
                    </span>
                  </div>
                  {p.description && (
                    <p className="text-neutral-700">{p.description}</p>
                  )}
                  {p.repo_path && (
                    <p className="text-xs text-neutral-600">{p.repo_path}</p>
                  )}
                </div>

                {!activeSession && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleClockIn(p.id)}
                    className="border border-neutral-300 px-3 py-1 text-sm disabled:opacity-50"
                  >
                    Clock-in
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Tugas Hari Ini ({schedules.length})</h2>
          <button
            type="button"
            onClick={() => onNavigate('schedule')}
            className="border border-neutral-300 px-2 py-1 text-xs"
          >
            Kelola Schedule
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-neutral-600">Memuat...</p>
        ) : schedules.length === 0 ? (
          <p className="border border-neutral-300 p-4 text-sm text-neutral-600">
            Belum ada tugas untuk hari ini.
          </p>
        ) : (
          <ul className="divide-y divide-neutral-300 border border-neutral-300">
            {schedules.map((s) => (
              <li key={s.id} className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div>
                    <span className="font-semibold">{s.title}</span>{' '}
                    <span className="text-neutral-600">
                      ({s.project_code} - {s.target_minutes} menit) [{s.status}]
                    </span>
                  </div>
                  {s.standup_note && (
                    <p className="text-neutral-700">Brief/Standup: {s.standup_note}</p>
                  )}
                </div>

                {!activeSession && s.status !== 'done' && s.status !== 'skipped' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleClockIn(s.project_id, s.id, s.standup_note)}
                    className="border border-neutral-900 px-3 py-1 text-sm disabled:opacity-50"
                  >
                    Clock-in
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function PortalShell({ user, onLogout }) {
  const [loggingOut, setLoggingOut] = useState(false)
  const [tab, setTab] = useState('dashboard')

  async function handleLogout() {
    setLoggingOut(true)
    try {
      await logout()
      onLogout()
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <div className="min-h-screen">
      <header className="flex flex-col gap-3 border-b border-neutral-300 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-sm font-semibold">Mini ERP Internal</span>
          <nav aria-label="Menu utama" className="flex gap-2 text-sm">
            {[
              { id: 'dashboard', label: 'Dashboard' },
              { id: 'projects', label: 'Projects' },
              { id: 'schedule', label: 'Schedule' },
              { id: 'reports', label: 'Reports' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={
                  tab === item.id
                    ? 'border border-neutral-900 bg-neutral-900 px-3 py-1 text-white'
                    : 'border border-neutral-300 px-3 py-1'
                }
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span>{user.name}</span>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="border border-neutral-300 px-3 py-1 text-sm disabled:opacity-50"
          >
            {loggingOut ? 'Keluar...' : 'Logout'}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-8">
        {tab === 'projects' && <ProjectsPage />}
        {tab === 'schedule' && <SchedulePage onClockIn={() => setTab('dashboard')} />}
        {tab === 'reports' && <ReportsPage />}
        {tab === 'dashboard' && <DashboardHome user={user} onNavigate={setTab} />}
      </main>
    </div>
  )
}

export default function App() {
  const [loading, setLoading] = useState(true)
  const [hasUser, setHasUser] = useState(false)
  const [user, setUser] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getAuthStatus()
      .then((data) => {
        if (!active) return
        setHasUser(Boolean(data.has_user))
        setUser(data.authenticated ? data.user : null)
      })
      .catch((err) => {
        if (!active) return
        setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  if (loading) {
    return <p className="p-6 text-sm">Memuat...</p>
  }

  if (error) {
    return (
      <main className="p-6 text-sm">
        <p>Gagal terhubung ke backend: {error}</p>
      </main>
    )
  }

  if (user) {
    return <PortalShell user={user} onLogout={() => setUser(null)} />
  }

  if (!hasUser) {
    return (
      <SetupForm
        onSuccess={(createdUser) => {
          setHasUser(true)
          setUser(createdUser)
        }}
      />
    )
  }

  return <LoginForm onSuccess={(loggedInUser) => setUser(loggedInUser)} />
}
