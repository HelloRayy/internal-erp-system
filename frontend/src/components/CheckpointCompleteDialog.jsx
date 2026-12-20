import { formatMoney, formatShortDuration } from '../lib/format'

export default function CheckpointCompleteDialog({ result, onClose, onNextCheckpoint }) {
  if (!result) return null

  const { title, earnedAmount, currency, activeSeconds, nextCheckpoint } = result

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cp-complete-title"
      className="fixed inset-0 z-50 grid place-items-center bg-black/25 p-4 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-[400px] rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-6 py-7 text-center shadow-[0_16px_40px_rgba(23,23,23,0.12)]">
        <div className="mx-auto mb-3.5 grid h-11 w-11 place-items-center rounded-full bg-[var(--taste-green-bg)] text-[18px] font-semibold text-[var(--taste-green)]">
          &check;
        </div>
        <h2
          id="cp-complete-title"
          className="text-[20px] leading-[26px] font-semibold tracking-[-0.025em] text-[var(--taste-ink)]"
        >
          Selamat! Tugas Selesai
        </h2>
        <p className="mt-1.5 text-[14px] leading-[20px] text-[var(--taste-ink-soft)]">
          {title || 'Sesi fokus berhasil diselesaikan'}
        </p>

        <div className="mt-4.5 text-[28px] leading-none font-semibold tracking-[-0.03em] text-[var(--taste-green)] tabular-nums">
          +{formatMoney(earnedAmount, currency)}
        </div>
        <div className="mt-1.5 text-[13px] text-[var(--taste-ink-soft)] tabular-nums">
          Waktu fokus · {formatShortDuration(activeSeconds)}
        </div>

        <div className="mt-5.5 flex justify-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-3.5 py-2 text-[12px] font-medium text-[var(--taste-ink)] transition-colors hover:bg-[var(--taste-surface)]"
          >
            Tutup
          </button>
          {nextCheckpoint && (
            <button
              type="button"
              onClick={() => onNextCheckpoint(nextCheckpoint)}
              className="rounded-[8px] bg-[var(--taste-blue)] px-4 py-2 text-[12px] font-medium text-white transition-all hover:bg-[var(--taste-blue-hover)] active:scale-[0.98]"
            >
              Lanjut Checkpoint Berikutnya &rarr;
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
