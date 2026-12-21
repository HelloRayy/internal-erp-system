export function extractGeminiQuota(agyUsage) {
  if (!agyUsage?.available || !Array.isArray(agyUsage.groups)) return null
  let f5h = null
  let fWeekly = null
  for (const g of agyUsage.groups) {
    for (const b of g.buckets || []) {
      if (b.id === 'gemini-5h') f5h = b.remaining_fraction
      if (b.id === 'gemini-weekly') fWeekly = b.remaining_fraction
    }
  }
  if (f5h === null && fWeekly === null) return null
  return { f5h, fWeekly }
}

export function formatQuotaDelta(startFrac, currentFrac) {
  if (startFrac == null || startFrac < 0 || currentFrac == null || currentFrac < 0) {
    return null
  }
  const diffPct = Math.round((currentFrac - startFrac) * 100)
  if (diffPct > 0) {
    return { text: 'Reset', tone: 'text-[var(--taste-green)]', usedPct: 0 }
  }
  if (diffPct === 0) {
    return { text: '0%', tone: 'text-[var(--taste-ink-muted)]', usedPct: 0 }
  }
  return { text: `${diffPct}%`, tone: 'text-[#c2410c]', usedPct: Math.abs(diffPct) }
}
