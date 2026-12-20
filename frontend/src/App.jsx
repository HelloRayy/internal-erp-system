import { useCallback, useEffect, useState } from 'react'
import {
  clockIn,
  clockOut,
  getActiveSession,
  getAuthStatus,
  listProjectSchedules,
  logout,
  patchSchedule,
} from './api'
import AppHeader from './components/AppHeader'
import CheckpointCompleteDialog from './components/CheckpointCompleteDialog'
import FloatingFocusTimer from './components/FloatingFocusTimer'
import Sidebar from './components/Sidebar'
import { LoginForm, SetupForm } from './pages/AuthPages'
import CheckpointWorkspacePage from './pages/CheckpointWorkspacePage'
import ClientsPage from './pages/ClientsPage'
import DashboardPage from './pages/DashboardPage'
import ProjectDetailPage from './pages/ProjectDetailPage'
import ProjectsPage from './pages/ProjectsPage'
import ReportsPage from './pages/ReportsPage'
import SchedulePage from './pages/SchedulePage'
import TimerPage from './pages/TimerPage'
import TimesheetPage from './pages/TimesheetPage'

function parseRoute(pathname) {
  const cpMatch = pathname.match(/^\/projects\/(\d+)\/checkpoint\/(\d+)\/?$/)
  if (cpMatch) {
    return { tab: 'checkpoint', projectId: Number(cpMatch[1]), checkpointId: Number(cpMatch[2]) }
  }
  const projMatch = pathname.match(/^\/projects\/(\d+)\/?$/)
  if (projMatch) {
    return { tab: 'project_detail', projectId: Number(projMatch[1]), checkpointId: null }
  }
  const simple = pathname.replace(/^\/+|\/+$/g, '')
  if (['projects', 'clients', 'timesheet', 'schedule', 'reports', 'timer'].includes(simple)) {
    return { tab: simple, projectId: null, checkpointId: null }
  }
  return { tab: 'dashboard', projectId: null, checkpointId: null }
}

function buildPath(tab, projectId, checkpointId) {
  if (tab === 'checkpoint' && projectId && checkpointId) {
    return `/projects/${projectId}/checkpoint/${checkpointId}`
  }
  if (tab === 'project_detail' && projectId) {
    return `/projects/${projectId}`
  }
  if (tab === 'dashboard') return '/'
  return `/${tab}`
}

function PortalShell({ user, onLogout }) {
  const initial = parseRoute(window.location.pathname)
  const [loggingOut, setLoggingOut] = useState(false)
  const [tab, setTab] = useState(initial.tab)
  const [selectedProjectId, setSelectedProjectId] = useState(initial.projectId)
  const [selectedCheckpointId, setSelectedCheckpointId] = useState(initial.checkpointId)
  const [searchQuery, setSearchQuery] = useState('')
  const [newTaskSignal, setNewTaskSignal] = useState(0)
  const [activeSession, setActiveSession] = useState(null)
  const [finishingSession, setFinishingSession] = useState(false)
  const [completeResult, setCompleteResult] = useState(null)

  const navigate = useCallback((nextTab, nextProjId = null, nextCpId = null) => {
    setTab(nextTab)
    setSelectedProjectId(nextProjId)
    setSelectedCheckpointId(nextCpId)
    const nextPath = buildPath(nextTab, nextProjId, nextCpId)
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath)
    }
  }, [])

  useEffect(() => {
    const onPop = () => {
      const r = parseRoute(window.location.pathname)
      setTab(r.tab)
      setSelectedProjectId(r.projectId)
      setSelectedCheckpointId(r.checkpointId)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const refreshActiveSession = useCallback(async () => {
    try {
      const data = await getActiveSession()
      setActiveSession(data.active ? data.session : null)
    } catch {
      // ignore transient errors
    }
  }, [])

  useEffect(() => {
    refreshActiveSession()
    const id = setInterval(refreshActiveSession, 15000)
    return () => clearInterval(id)
  }, [refreshActiveSession])

  function openProjectDetail(id) {
    navigate('project_detail', id, null)
  }

  function openCheckpoint(projectId, checkpointId) {
    if (checkpointId) {
      navigate('checkpoint', projectId, checkpointId)
    } else {
      navigate('project_detail', projectId, null)
    }
  }

  function handleHeaderNewTask() {
    navigate('schedule')
    setNewTaskSignal((n) => n + 1)
  }

  async function handleFinishSession(session) {
    if (!session) return
    setFinishingSession(true)
    try {
      const res = await clockOut({})
      const ended = res.session || {}
      if (session.schedule_id) {
        await patchSchedule(session.schedule_id, { status: 'done' }).catch(() => {})
      }
      let nextCp = null
      try {
        const schRes = await listProjectSchedules(session.project_id)
        const list = schRes.schedules || []
        const remaining = list.filter(
          (s) => s.status !== 'done' && Number(s.id) !== Number(session.schedule_id)
        )
        if (remaining.length > 0) {
          nextCp = remaining[0]
        }
      } catch {
        // ignore
      }
      setActiveSession(null)
      setCompleteResult({
        projectId: session.project_id,
        title: session.schedule_title || session.project_name,
        earnedAmount: ended.earned_amount ?? session.earned_amount ?? 0,
        currency: session.currency || 'IDR',
        activeSeconds: ended.active_seconds ?? session.active_seconds ?? 0,
        nextCheckpoint: nextCp,
      })
    } finally {
      setFinishingSession(false)
    }
  }

  async function handleNextCheckpoint(nextCp) {
    if (!nextCp || !completeResult) return
    const projectId = completeResult.projectId
    setCompleteResult(null)
    try {
      await clockIn({
        project_id: Number(projectId),
        schedule_id: Number(nextCp.id),
        standup_note: nextCp.standup_note || '',
      })
      await patchSchedule(nextCp.id, { status: 'in_progress' }).catch(() => {})
      await refreshActiveSession()
    } catch {
      // navigate anyway
    }
    navigate('checkpoint', projectId, nextCp.id)
  }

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
        onSelect={(next) => navigate(next)}
        onLogout={handleLogout}
        loggingOut={loggingOut}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          tab={tab}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onNewTask={handleHeaderNewTask}
        />

        <main className="min-w-0 flex-1 px-5 py-5 md:px-8 md:py-6">
          <div className="mx-auto w-full max-w-[1160px]">
            {tab === 'timer' && <TimerPage searchQuery={searchQuery} />}
            {tab === 'projects' && (
              <ProjectsPage searchQuery={searchQuery} onOpenProject={openProjectDetail} />
            )}
            {tab === 'clients' && <ClientsPage />}
            {tab === 'timesheet' && <TimesheetPage />}
            {tab === 'project_detail' && (
              <ProjectDetailPage
                projectId={selectedProjectId}
                onBack={() => navigate('dashboard')}
                onOpenTimer={() => navigate('timer')}
                onOpenReports={() => navigate('reports')}
                onOpenCheckpoint={openCheckpoint}
              />
            )}
            {tab === 'checkpoint' && (
              <CheckpointWorkspacePage
                projectId={selectedProjectId}
                checkpointId={selectedCheckpointId}
                activeSession={activeSession}
                onSessionChange={refreshActiveSession}
                onBackToProject={() => openProjectDetail(selectedProjectId)}
                onOpenCheckpoint={openCheckpoint}
                onFinishSession={handleFinishSession}
              />
            )}
            {tab === 'schedule' && (
              <SchedulePage
                searchQuery={searchQuery}
                newTaskSignal={newTaskSignal}
                onClockIn={() => navigate('timer')}
              />
            )}
            {tab === 'reports' && <ReportsPage />}
            {tab === 'dashboard' && (
              <DashboardPage
                user={user}
                searchQuery={searchQuery}
                onNavigate={(next) => navigate(next)}
                onOpenProject={openProjectDetail}
              />
            )}
          </div>
        </main>
      </div>

      <FloatingFocusTimer
        session={activeSession}
        onOpenCheckpoint={openCheckpoint}
        onFinish={handleFinishSession}
        finishing={finishingSession}
      />

      <CheckpointCompleteDialog
        result={completeResult}
        onClose={() => setCompleteResult(null)}
        onNextCheckpoint={handleNextCheckpoint}
      />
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
