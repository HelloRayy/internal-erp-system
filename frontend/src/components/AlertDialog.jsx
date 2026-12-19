import { useEffect, useId, useRef } from 'react'

/**
 * Modal konfirmasi bergaya AlertDialog (pengganti window.confirm bawaan browser).
 * Mendukung Escape untuk batal, backdrop click, dan fokus otomatis ke tombol aman.
 */
export default function AlertDialog({
  open,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  tone = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}) {
  const titleId = useId()
  const descId = useId()
  const cancelBtnRef = useRef(null)

  useEffect(() => {
    if (!open) return
    cancelBtnRef.current?.focus()

    function handleKeyDown(e) {
      if (e.key === 'Escape' && !loading) {
        e.preventDefault()
        onCancel?.()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, loading, onCancel])

  if (!open) return null

  const confirmClass =
    tone === 'danger'
      ? 'bg-[#dc2626] text-white hover:bg-[#b91c1c] hover:shadow-[0_2px_8px_rgba(220,38,38,0.22)]'
      : 'bg-[var(--taste-blue)] text-white hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)]'

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/15 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!loading) onCancel?.()
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-5 shadow-[0_12px_32px_rgba(0,0,0,0.08)]"
      >
        <div className="space-y-1.5">
          <h2
            id={titleId}
            className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--taste-ink)]"
          >
            {title}
          </h2>
          {description && (
            <p
              id={descId}
              className="text-[13px] leading-relaxed text-[var(--taste-ink-soft)]"
            >
              {description}
            </p>
          )}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3.5 py-2 text-[12px] font-medium text-[var(--taste-ink)] transition-colors hover:bg-[var(--taste-surface)] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`rounded-[8px] px-3.5 py-2 text-[12px] font-medium transition-all active:scale-[0.97] disabled:opacity-50 ${confirmClass}`}
          >
            {loading ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
