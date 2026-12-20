const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'projects', label: 'Projects' },
  { id: 'clients', label: 'Clients' },
  { id: 'timesheet', label: 'Timesheet' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'reports', label: 'Reports' },
  { id: 'timer', label: 'Timer' },
]

function NavIcon({ id, active }) {
  const stroke = active ? '#171717' : '#6b6b6b'
  const common = {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke,
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }

  switch (id) {
    case 'dashboard':
      return (
        <svg {...common}>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 10v10h14V10" />
        </svg>
      )
    case 'timer':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      )
    case 'projects':
      return (
        <svg {...common}>
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
        </svg>
      )
    case 'schedule':
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 10h18" />
        </svg>
      )
    case 'reports':
      return (
        <svg {...common}>
          <path d="M4 19h16M7 16V9M12 16V5M17 16v-4" />
        </svg>
      )
    case 'clients':
      return (
        <svg {...common}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      )
    case 'timesheet':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M3 10h18M9 4v16M15 4v16" />
        </svg>
      )
    default:
      return null
  }
}

export default function Sidebar({ user, tab, onSelect, onLogout, loggingOut, counts = {} }) {
  const initial = (user?.name || 'U').trim().charAt(0).toUpperCase()

  return (
    <aside className="flex w-full flex-col border-b border-[var(--taste-line)] bg-[var(--taste-ground)] md:sticky md:top-0 md:h-screen md:w-[220px] md:shrink-0 md:border-r md:border-b-0">
      <div className="flex items-center justify-between px-4 py-4">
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

        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          className="rounded-[8px] border border-[var(--taste-line)] px-2.5 py-1 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)] disabled:opacity-50 md:hidden"
        >
          {loggingOut ? '...' : 'Logout'}
        </button>
      </div>

      <nav aria-label="Menu utama" className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-visible md:pt-2">
        <span className="mb-1 hidden px-2.5 text-[11px] font-medium tracking-[0.06em] text-[var(--taste-ink-muted)] uppercase md:block">
          Workspace
        </span>

        {NAV_ITEMS.map((item) => {
          const active = tab === item.id
          const count = counts[item.id]
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`flex shrink-0 items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-[13px] transition-colors duration-150 ${
                active
                  ? 'bg-[var(--taste-surface)] font-semibold text-[var(--taste-ink)]'
                  : 'font-medium text-[var(--taste-ink-soft)] hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <NavIcon id={item.id} active={active} />
                <span>{item.label}</span>
              </span>
              {typeof count === 'number' && (
                <span
                  className={`hidden text-[12px] tabular-nums md:inline ${
                    active ? 'text-[var(--taste-ink)]' : 'text-[var(--taste-ink-muted)]'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <div className="hidden border-t border-[var(--taste-line)] p-3 md:block">
        <div className="mb-2 flex items-center gap-2.5 px-1">
          <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#ede9fe] text-[12px] font-semibold text-[#5b21b6]">
            {initial}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-[var(--taste-ink)]">{user.name}</p>
            <p className="truncate text-[11px] text-[var(--taste-ink-muted)]">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-1.5 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors duration-150 hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)] active:scale-[0.98] disabled:opacity-50"
        >
          {loggingOut ? 'Keluar...' : 'Logout'}
        </button>
      </div>
    </aside>
  )
}
