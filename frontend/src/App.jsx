import { useEffect, useState } from 'react'
import { getAuthStatus, login, logout, setupAccount } from './api'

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

function PortalShell({ user, onLogout }) {
  const [loggingOut, setLoggingOut] = useState(false)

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
      <header className="flex items-center justify-between border-b border-neutral-300 px-6 py-3">
        <span className="text-sm font-semibold">Mini ERP Internal</span>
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

      <main className="mx-auto max-w-3xl px-6 py-8">
        <h1 className="text-lg font-semibold">Dashboard (Kerangka Fase 1)</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Login aktif sebagai {user.email} ({user.role}).
        </p>

        <nav aria-label="Menu utama" className="mt-6 border-t border-neutral-300 pt-4">
          <ul className="space-y-2 text-sm">
            <li>Projects & Rate Registry (Fase 2)</li>
            <li>Today&apos;s Schedule & Check-in (Fase 2)</li>
            <li>Active Shift & Tracking (Fase 3)</li>
            <li>Salary Dashboard & Reports (Fase 4)</li>
          </ul>
        </nav>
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
