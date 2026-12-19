import { useState } from 'react'
import { login, setupAccount } from '../api'

function BrandHeader({ title, subtitle }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2.5">
        <div className="grid h-7 w-7 place-items-center rounded-[8px] bg-[var(--taste-blue)] text-white">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="12" cy="5" r="2" />
            <circle cx="12" cy="19" r="2" />
            <circle cx="5" cy="12" r="2" />
            <circle cx="19" cy="12" r="2" />
            <circle cx="7" cy="7" r="2" />
            <circle cx="17" cy="17" r="2" />
            <circle cx="17" cy="7" r="2" />
            <circle cx="7" cy="17" r="2" />
          </svg>
        </div>
        <span className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]">
          Mini ERP
        </span>
      </div>
      <h1 className="pt-2 text-[20px] font-semibold tracking-[-0.02em] text-[var(--taste-ink)]">
        {title}
      </h1>
      <p className="text-[13px] text-[var(--taste-ink-soft)]">{subtitle}</p>
    </div>
  )
}

export function SetupForm({ onSuccess }) {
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
    <main className="grid min-h-screen place-items-center bg-[var(--taste-surface)]/50 px-4 py-12">
      <div className="w-full max-w-[380px] rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-6">
        <BrandHeader
          title="Setup Akun Awal"
          subtitle="Buat akun lokal pertama untuk masuk ke portal internal."
        />

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="setup-name" className="block text-[12px] font-medium text-[var(--taste-ink-soft)]">
              Nama
            </label>
            <input
              id="setup-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 text-[13px] text-[var(--taste-ink)] outline-none focus:border-[var(--taste-blue)]"
            />
          </div>

          <div>
            <label htmlFor="setup-email" className="block text-[12px] font-medium text-[var(--taste-ink-soft)]">
              Email
            </label>
            <input
              id="setup-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 text-[13px] text-[var(--taste-ink)] outline-none focus:border-[var(--taste-blue)]"
            />
          </div>

          <div>
            <label htmlFor="setup-password" className="block text-[12px] font-medium text-[var(--taste-ink-soft)]">
              Password (minimal 6 karakter)
            </label>
            <input
              id="setup-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 text-[13px] text-[var(--taste-ink)] outline-none focus:border-[var(--taste-blue)]"
            />
          </div>

          {error && (
            <p role="alert" className="text-[12px] text-[#b91c1c]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-[8px] bg-[var(--taste-blue)] px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] active:scale-[0.98] disabled:opacity-50"
          >
            {submitting ? 'Menyimpan...' : 'Buat Akun & Masuk'}
          </button>
        </form>
      </div>
    </main>
  )
}

export function LoginForm({ onSuccess }) {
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
    <main className="grid min-h-screen place-items-center bg-[var(--taste-surface)]/50 px-4 py-12">
      <div className="w-full max-w-[380px] rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-6">
        <BrandHeader
          title="Masuk ke Mini ERP"
          subtitle="Portal kerja dan pencatatan sesi lokal."
        />

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-[12px] font-medium text-[var(--taste-ink-soft)]">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 text-[13px] text-[var(--taste-ink)] outline-none focus:border-[var(--taste-blue)]"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-[12px] font-medium text-[var(--taste-ink-soft)]">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 text-[13px] text-[var(--taste-ink)] outline-none focus:border-[var(--taste-blue)]"
            />
          </div>

          {error && (
            <p role="alert" className="text-[12px] text-[#b91c1c]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-[8px] bg-[var(--taste-blue)] px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] active:scale-[0.98] disabled:opacity-50"
          >
            {submitting ? 'Memeriksa...' : 'Masuk'}
          </button>
        </form>
      </div>
    </main>
  )
}
