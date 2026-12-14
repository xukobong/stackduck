import { useEffect, useState } from 'react'

const REPO = 'xukobong/stackduck'
const CACHE_KEY = 'stackduck:gh-stars'
const CACHE_MS = 60 * 60 * 1000

export function GitHubIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 2-.27c.68 0 1.36.09 2 .27 1.53-1.03 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}

function readCache(): number | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const { n, at } = JSON.parse(raw) as { n: number; at: number }
    return Date.now() - at < CACHE_MS && Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

/** The repo's star count, cached for an hour so visitors stay well under GitHub's rate limit. */
function useStars() {
  const [stars, setStars] = useState<number | null>(readCache)
  useEffect(() => {
    if (stars !== null) return
    const ctl = new AbortController()
    fetch(`https://api.github.com/repos/${REPO}`, { signal: ctl.signal, headers: { Accept: 'application/vnd.github+json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { stargazers_count?: number } | null) => {
        if (typeof d?.stargazers_count !== 'number') return
        setStars(d.stargazers_count)
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ n: d.stargazers_count, at: Date.now() })) } catch { /* storage full or blocked */ }
      })
      .catch(() => { /* offline or rate-limited: the button still says Star */ })
    return () => ctl.abort()
  }, [stars])
  return stars
}

const compact = (n: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)

/** "Star on GitHub" with the live count; just "Star" when the count can't be read. */
export default function GitHubStars({ className = '' }: { className?: string }) {
  const stars = useStars()
  return (
    <a
      href={`https://github.com/${REPO}`}
      target="_blank"
      rel="noreferrer"
      className={`gh-stars ${className}`}
      aria-label={stars !== null ? `Star Stackduck on GitHub, ${stars} stars` : 'Star Stackduck on GitHub'}
    >
      <GitHubIcon size={16} />
      <span>Star</span>
      {stars !== null && <span className="gh-count">{compact(stars)}</span>}
    </a>
  )
}
