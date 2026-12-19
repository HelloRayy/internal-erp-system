import { useEffect, useState } from 'react'
import { getAuthStatus, logout } from './api'
import { LoginForm, SetupForm } from './pages/AuthPages'
import DashboardPage from './pages/DashboardPage'
import ProjectsPage from './pages/ProjectsPage'
import ReportsPage from './pages/ReportsPage'
import SchedulePage from './pages/SchedulePage'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'projects', label: 'Projects' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'reports', label: 'Reports' },
]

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
            {NAV_ITEMS.map((item) => (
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
        {tab === 'dashboard' && <DashboardPage user={user} onNavigate={setTab} />}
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
