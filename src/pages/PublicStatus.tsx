import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ExternalLink } from '../components/icons'
import { api, ApiError } from '../lib/api'
import { StackduckMark } from '../components/Logo'
import { Sparkline, TrendDelta, deltaTone } from '../components/Sparkline'
import { formatMetricValue, freshness } from '../lib/metricPresentation'
import type { MetricType } from '../types'

interface PublicStatusData {
  name: string
  description: string | null
  liveUrl: string | null
  state: 'operational' | 'degraded' | 'down' | 'unknown'
  updatedAt: string | null
  uptime: { current: number | null; days: Array<{ date: string; value: number | null }> } | null
  metrics: Array<{ label: string; metricType: MetricType; key: string; value: number; currency: string | null; spark: Array<number | null>; deltaPct: number | null; polarity: 'higher_is_better' | 'higher_is_worse' }>
  badge: boolean
}

const STATE: Record<PublicStatusData['state'], { label: string; dot: string; blurb: string }> = {
  operational: { label: 'All systems operational', dot: 'status-green', blurb: 'Everything is running normally.' },
  degraded: { label: 'Some issues', dot: 'status-amber', blurb: 'Something isn’t quite right. The team has been alerted.' },
  down: { label: 'Down', dot: 'status-red', blurb: 'The service isn’t responding right now. The team has been alerted.' },
  unknown: { label: 'Status unknown', dot: 'status-gray', blurb: 'No recent health data has been reported.' },
}

/** Uptime for a day from its worst reading: availability % or a 0/1 status. */
function dayClass(v: number | null): { cls: string; label: string } {
  if (v === null) return { cls: 'bg-inset', label: 'No data' }
  const pct = v <= 1 ? v * 100 : v
  if (pct >= 99.5) return { cls: 'bg-mint-pulse', label: 'Operational' }
  if (pct > 0) return { cls: 'bg-butter-yellow', label: `Partial (${Math.round(pct * 10) / 10}%)` }
  return { cls: 'bg-coral-emphasis', label: 'Outage' }
}

/** Public status page at /s/:slug — no sign-in, no app chrome. */
export default function PublicStatus() {
  const { slug } = useParams()
  const [data, setData] = useState<PublicStatusData | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = () => api<PublicStatusData>(`/v1/public/${encodeURIComponent(slug ?? '')}`)
      .then((d) => { if (!cancelled) { setData(d); document.title = `${d.name} status` } })
      .catch((e) => { if (!cancelled && e instanceof ApiError && e.status === 404) setMissing(true) })
    void load()
    const timer = window.setInterval(load, 60_000)
    return () => { cancelled = true; window.clearInterval(timer) }
  }, [slug])

  if (missing) {
    return <main className="mx-auto max-w-xl px-6 py-24 text-center font-inter">
      <h1 className="font-display text-3xl font-bold tracking-[-0.045em]">This status page doesn’t exist</h1>
      <p className="mt-2 text-sm text-ink-muted">The link may be wrong, or the owner turned the page off.</p>
    </main>
  }
  if (!data) return <main className="morning mx-auto max-w-2xl px-6 py-24" aria-busy="true"><div className="skeleton h-8 w-48" /><div className="skeleton mt-6 h-24 w-full" /></main>

  const s = STATE[data.state]
  const up = data.uptime?.days.filter((d) => d.value !== null) ?? []
  const upPct = up.length ? up.reduce((a, d) => a + Math.min(100, d.value! <= 1 ? d.value! * 100 : d.value!), 0) / up.length : null

  return (
    <div className="min-h-screen bg-canvas font-inter text-ink">
      <main className="morning mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-16">
        <header>
          <h1 className="font-display text-4xl font-bold leading-none tracking-[-0.05em]">{data.name}</h1>
          {data.description && <p className="mt-2 text-sm text-ink-secondary">{data.description}</p>}
          {data.liveUrl && /^https?:\/\//.test(data.liveUrl) && <a href={data.liveUrl} target="_blank" rel="noreferrer nofollow" className="text-link mt-2 inline-flex items-center gap-1 text-sm">{data.liveUrl.replace(/^https?:\/\//, '')}<ExternalLink size={13} aria-hidden="true" /></a>}
        </header>

        <section className="card mt-8" aria-live="polite">
          <p className="flex items-center gap-3 text-xl font-semibold"><span className={`status-dot ${s.dot} size-3`} aria-hidden="true" />{s.label}</p>
          <p className="mt-1 text-sm text-ink-muted">{s.blurb}</p>
        </section>

        {data.uptime && (
          <section className="card mt-4" aria-labelledby="uptime-heading">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="uptime-heading" className="text-sm font-semibold">Last 30 days</h2>
              {upPct !== null && <p className="text-sm text-ink-muted"><span className="font-semibold text-ink tabular-nums">{Math.round(upPct * 100) / 100}%</span> uptime</p>}
            </div>
            <ol className="mt-3 flex h-9 gap-[3px]" aria-label="Daily uptime, oldest first">
              {data.uptime.days.map((d) => {
                const c = dayClass(d.value)
                return <li key={d.date} className={`flex-1 rounded-[3px] ${c.cls}`} title={`${new Date(`${d.date}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${c.label}`}><span className="sr-only">{d.date}: {c.label}</span></li>
              })}
            </ol>
            <div className="mt-1.5 flex justify-between text-xs text-ink-muted"><span>30 days ago</span><span>Today</span></div>
          </section>
        )}

        {data.metrics.length > 0 && (
          <section className="mt-4 grid gap-4 sm:grid-cols-2" aria-label="Project metrics">
            {data.metrics.map((m) => (
              <div key={`${m.metricType}/${m.key}`} className="card">
                <p className="text-xs text-ink-muted">{m.label}</p>
                <p className="metric-number mt-1 text-2xl font-semibold">{formatMetricValue(m.metricType, m.key, m.value, m.currency, true)}</p>
                <div className="mt-2 flex items-center gap-2">
                  <Sparkline values={m.spark} tone={deltaTone(m.deltaPct, m.polarity)} width={96} height={22} />
                  <TrendDelta trend={{ ...m, anomaly: null }} />
                </div>
              </div>
            ))}
          </section>
        )}

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-muted">
          <span>{data.updatedAt ? `Updated ${freshness(data.updatedAt).toLowerCase()}` : 'No data yet'} · refreshes every minute</span>
          {data.badge && (
            <Link to="/" className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 font-medium text-ink hover:border-line-strong">
              <StackduckMark size={14} />Made with Stackduck
            </Link>
          )}
        </footer>
      </main>
    </div>
  )
}
