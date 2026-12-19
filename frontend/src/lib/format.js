export function formatRate(amount, currency = 'IDR') {
  if (currency === 'USD') {
    return `$${Number(amount || 0).toLocaleString('en-US')}/jam`
  }
  return `Rp ${Number(amount || 0).toLocaleString('id-ID')}/jam`
}

export function formatMoney(amount, currency = 'IDR') {
  if (currency === 'USD') {
    return `$${Number(amount || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`
  }
  return `Rp ${Math.round(Number(amount || 0)).toLocaleString('id-ID')}`
}

export function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds || 0))
  const h = String(Math.floor(sec / 3600)).padStart(2, '0')
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0')
  const s = String(sec % 60).padStart(2, '0')
  return `${h}:${m}:${s}`
}

export function formatShortDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds || 0))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return `${h}j ${m}m ${s}d`
}
