import { useEffect, useRef } from 'react'

const TAB_LABELS = {
  dashboard: 'Dashboard',
  timer: 'Timer',
  projects: 'Projects',
  project_detail: 'Projects / Detail',
  checkpoint: 'Projects / Checkpoint',
  clients: 'Clients',
  timesheet: 'Timesheet',
  schedule: 'Schedule',
  reports: 'Reports',
}

export default function AppHeader({ tab, searchQuery, onSearchChange, onNewTask }) {
  const inputRef = useRef(null)

  useEffect(() => {
    function onKeyDown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <header className="sticky top-0 z-10 flex h-[52px] items-center justify-between gap-4 border-b border-[var(--taste-line)] bg-[var(--taste-ground)] px-5 md:px-6">
      <div className="flex items-center gap-2 text-[13px]">
        <span className="text-[var(--taste-ink-soft)]">Mini ERP</span>
        <span className="text-[var(--taste-ink-muted)]">/</span>
        <span className="font-semibold text-[var(--taste-ink)]">
          {TAB_LABELS[tab] || 'Dashboard'}
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        <label className="hidden h-[34px] w-60 items-center gap-2 rounded-[8px] bg-[var(--taste-surface)] px-2.5 text-[12px] text-[var(--taste-ink-soft)] sm:flex">
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Cari project atau task..."
            className="w-full bg-transparent text-[12px] text-[var(--taste-ink)] outline-none placeholder:text-[var(--taste-ink-muted)]"
          />
          <span className="shrink-0 rounded-[4px] border border-[var(--taste-line)] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[var(--taste-ink-muted)]">
            Ctrl K
          </span>
        </label>

        <button
          type="button"
          onClick={onNewTask}
          className="h-[34px] shrink-0 rounded-[8px] border border-[var(--taste-line)] bg-white px-3 text-[12px] font-medium text-[var(--taste-ink)] transition-colors duration-150 hover:bg-[var(--taste-surface)] active:scale-[0.97]"
        >
          + New task
        </button>
      </div>
    </header>
  )
}
