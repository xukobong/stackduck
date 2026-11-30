/** "just now", "12m ago", "3h ago", "2d ago" — null for a missing or invalid timestamp. */
export function timeAgo(ts: string | null | undefined, now = Date.now()): string | null {
  if (!ts) return null
  const ms = new Date(ts).getTime()
  if (Number.isNaN(ms)) return null
  const mins = Math.max(0, Math.round((now - ms) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}
