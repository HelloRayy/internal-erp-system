/**
 * Toggle mode tampilan ringkas (misal Table / Cards atau List / Board / Calendar).
 */
export default function ViewSwitcher({ options = [], value, onChange, label = 'Mode tampilan' }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex items-center rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-surface)] p-0.5"
    >
      {options.map((opt) => {
        const active = value === opt.id
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={`rounded-[6px] px-2.5 py-1 text-[12px] font-medium transition-colors ${
              active
                ? 'bg-[var(--taste-ground)] text-[var(--taste-ink)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                : 'text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]'
            }`}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}
