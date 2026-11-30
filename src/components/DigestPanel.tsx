import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { api } from '../lib/api'
import type { Digest, DigestSeverity } from '../lib/contracts'

const DOT: Record<DigestSeverity, string> = { critical: 'status-red', warning: 'status-amber', good: 'status-green', info: 'status-gray' }
const SR: Record<DigestSeverity, string> = { critical: 'Needs action: ', warning: 'Warning: ', good: 'Good news: ', info: '' }
const VISIBLE = 5

/**
 * "What changed" — the same content as the digest email, in the app. Renders
 * nothing until there's at least one monitored project to talk about.
 */
export default function DigestPanel({ refreshKey }: { refreshKey?: number }) {
  const [digest, setDigest] = useState<Digest | null>(null)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    let cancelled = false
    api<{ digest: Digest }>('/v1/digest?period=daily')
      .then((r) => { if (!cancelled) setDigest(r.digest) })
      .catch(() => { /* The panel is a bonus; the portfolio still works without it. */ })
    return () => { cancelled = true }
  }, [refreshKey])

  if (!digest || digest.counts.projects - digest.unmonitored.length === 0) return null
  const items = expanded ? digest.items : digest.items.slice(0, VISIBLE)
  return (
    <section aria-labelledby="digest-heading" className="card mt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-inter text-xs font-semibold uppercase text-ink-muted">What changed</p>
          <h2 id="digest-heading" className="mt-1 font-inter text-lg font-semibold">{digest.headline}</h2>
        </div>
        <Link to="/account#digest" className="btn-ghost inline-flex items-center gap-2 text-sm"><Mail size={15} aria-hidden="true" />Email me this</Link>
      </div>
      {items.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2.5">
          {items.map((i, n) => (
            <li key={n} className="flex items-start gap-3 text-sm">
              <span className={`status-dot ${DOT[i.severity]} mt-1.5 shrink-0`} aria-hidden="true" />
              <p className="min-w-0">
                <span className="sr-only">{SR[i.severity]}</span>
                <Link to={`/projects/${i.projectId}`} className="font-semibold hover:underline">{i.projectName}</Link>
                <span className="text-ink-secondary"> — {i.text}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
      {digest.items.length > VISIBLE && (
        <button className="text-link mt-3 text-sm" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded}>
          {expanded ? 'Show less' : `Show ${digest.items.length - VISIBLE} more`}
        </button>
      )}
      {(digest.steady.length > 0 || digest.unmonitored.length > 0) && (
        <p className="mt-4 border-t border-line pt-3 text-xs text-ink-muted">
          {digest.steady.length > 0 && <>Steady: {digest.steady.join(', ')}.</>}
          {digest.steady.length > 0 && digest.unmonitored.length > 0 && ' '}
          {digest.unmonitored.length > 0 && <>Not connected yet: {digest.unmonitored.join(', ')}.</>}
        </p>
      )}
    </section>
  )
}
