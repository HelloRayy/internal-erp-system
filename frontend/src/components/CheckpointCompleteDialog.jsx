import { formatMoney, formatShortDuration } from '../lib/format'

export default function CheckpointCompleteDialog({ result, onClose, onNextCheckpoint }) {
  if (!result) return null

  const { title, earnedAmount, currency, activeSeconds, nextCheckpoint } = result

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cp-complete-title"
      className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-[420px] rounded-[16px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-7 pt-8 pb-6.5 text-center shadow-[0_20px_48px_rgba(23,23,23,0.14)]">
        <div className="relative mx-auto mb-3.5 grid h-14 w-14 place-items-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-[var(--taste-green-bg)] opacity-75" />
          <span className="relative grid h-12 w-12 place-items-center rounded-full bg-[var(--taste-green)] text-white shadow-[0_6px_16px_rgba(22,163,74,0.28)]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m5 12 5 5L20 7" />
            </svg>
          </span>
        </div>

        <span className="mb-2.5 inline-block rounded-full bg-[var(--taste-green-bg)] px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.08em] text-[#15803d] uppercase">
          Stage Clear
        </span>

        <h2
          id="cp-complete-title"
          className="text-[22px] leading-[28px] font-semibold tracking-[-0.025em] text-[var(--taste-ink)]"
        >
          Kerja Bagus! Tugas Selesai
        </h2>
        <p className="mt-1 text-[14px] leading-[20px] text-[var(--taste-ink-soft)]">
          {title || 'Sesi fokus berhasil diselesaikan'}
        </p>

        <div className="mt-5 grid grid-cols-2 overflow-hidden rounded-[12px] border border-[#bbf7d0] bg-[#f0fdf4]">
          <div className="px-3 py-3.5">
            <div className="text-[11px] font-medium text-[#15803d]">Total Pendapatan</div>
            <div className="mt-1 text-[22px] leading-[26px] font-semibold tracking-[-0.025em] text-[var(--taste-green)] tabular-nums">
              +{formatMoney(earnedAmount, currency)}
            </div>
          </div>
          <div className="border-l border-[#bbf7d0] bg-white/60 px-3 py-3.5">
            <div className="text-[11px] font-medium text-[var(--taste-ink-soft)]">Waktu Fokus</div>
            <div className="mt-1 text-[20px] leading-[26px] font-semibold tracking-[-0.02em] text-[var(--taste-ink)] tabular-nums">
              {formatShortDuration(activeSeconds)}
            </div>
          </div>
        </div>

        {nextCheckpoint && (
          <div className="mt-3.5 flex items-center justify-between gap-2 rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-surface)] px-3 py-2.5 text-left">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold tracking-[0.05em] text-[var(--taste-ink-muted)] uppercase">
                Checkpoint Berikutnya
              </div>
              <div className="truncate text-[12px] font-medium text-[var(--taste-ink)]">
                {nextCheckpoint.title}
              </div>
            </div>
            <span className="shrink-0 text-[11px] text-[var(--taste-ink-soft)] tabular-nums">
              {nextCheckpoint.target_minutes || 60}m
            </span>
          </div>
        )}

        <div
          className={`mt-4.5 grid gap-2.5 ${
            nextCheckpoint ? 'grid-cols-[1fr_1.6fr]' : 'grid-cols-1'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className="rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--taste-ink)] transition-colors hover:bg-[var(--taste-surface)]"
          >
            {nextCheckpoint ? 'Istirahat Dulu' : 'Tutup'}
          </button>
          {nextCheckpoint && (
            <button
              type="button"
              onClick={() => onNextCheckpoint(nextCheckpoint)}
              className="rounded-[8px] bg-[var(--taste-blue)] px-4 py-2.5 text-[13px] font-medium text-white transition-all hover:bg-[var(--taste-blue-hover)] active:scale-[0.98]"
            >
              Lanjut Checkpoint Berikutnya &rarr;
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
