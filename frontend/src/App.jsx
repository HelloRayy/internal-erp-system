import { useEffect, useState } from 'react'
import { getAuthStatus, logout } from './api'
import AppHeader from './components/AppHeader'
import Sidebar from './components/Sidebar'
import { LoginForm, SetupForm } from './pages/AuthPages'
import DashboardPage from './pages/DashboardPage'
import ProjectsPage from './pages/ProjectsPage'
import ReportsPage from './pages/ReportsPage'
import SchedulePage from './pages/SchedulePage'
import TimerPage from './pages/TimerPage'

function PortalShell({ user, onLogout }) {
  const [loggingOut, setLoggingOut] = useState(false)
  const [tab, setTab] = useState('dashboard')
  const [searchQuery, setSearchQuery] = useState('')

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
    <div className="flex min-h-screen flex-col bg-[var(--taste-ground)] md:flex-row">
      <Sidebar
        user={user}
        tab={tab}
        onSelect={setTab}
        onLogout={handleLogout}
        loggingOut={loggingOut}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          tab={tab}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onNewTask={() => setTab('schedule')}
        />

        <main className="min-w-0 flex-1 px-5 py-6 md:px-8 md:py-8">
          <div className="mx-auto max-w-4xl">
            {tab === 'timer' && <TimerPage />}
            {tab === 'projects' && <ProjectsPage />}
            {tab === 'schedule' && <SchedulePage onClockIn={() => setTab('timer')} />}
            {tab === 'reports' && <ReportsPage />}
            {tab === 'dashboard' && (
              <DashboardPage user={user} searchQuery={searchQuery} onNavigate={setTab} />
            )}
          </div>
        </main>
      </div>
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
    return <p className="p-6 text-sm text-[var(--taste-ink-soft)]">Memuat...</p>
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
