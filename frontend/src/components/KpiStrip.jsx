const TONE_CLASS = {
  default: 'text-[var(--taste-ink)]',
  green: 'text-[var(--taste-green)]',
  blue: 'text-[var(--taste-blue)]',
  orange: 'text-[var(--taste-orange)]',
}

/**
 * Strip KPI 4-kolom bergaya tabel padat dengan pemisah hairline.
 * @param {{ items: Array<{ label: string, value: string|number, hint?: string, tone?: string }> }} props
 */
export default function KpiStrip({ items = [] }) {
  if (!items.length) return null

  return (
    <div className="grid grid-cols-2 divide-y divide-[var(--taste-line)] overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] lg:grid-cols-4 lg:divide-x lg:divide-y-0">
      {items.map((item) => (
        <div key={item.label} className="p-4">
          <p className="text-[12px] font-medium text-[var(--taste-ink-soft)]">{item.label}</p>
          <p
            className={`mt-1 text-[22px] font-semibold tracking-[-0.02em] tabular-nums ${
              TONE_CLASS[item.tone] || TONE_CLASS.default
            }`}
          >
            {item.value}
          </p>
          {item.hint && (
            <p className="mt-0.5 text-[11px] text-[var(--taste-ink-muted)] tabular-nums">
              {item.hint}
            </p>
          )}
        </div>
      ))}
    </div>
  )
}
