import type { MetricTrend } from '../lib/contracts'

/**
 * Tiny inline trend line for a card. Gaps (days without samples) break the
 * line instead of being drawn as zero, so a quiet source never looks like a
 * crash. Decorative: the delta text next to it carries the meaning.
 */
export function Sparkline({ values, tone = 'neutral', width = 72, height = 22 }: {
  values: Array<number | null>
  tone?: 'good' | 'bad' | 'neutral'
  width?: number
  height?: number
}) {
  const nums = values.filter((v): v is number => v !== null)
  if (nums.length < 2) return null
  const min = Math.min(...nums)
  const max = Math.max(...nums)
  const span = max - min || 1
  const step = width / Math.max(values.length - 1, 1)
  const y = (v: number) => (max === min ? height / 2 : height - 2 - ((v - min) / span) * (height - 4))
  // Split into runs of consecutive samples.
  const runs: string[] = []
  let current: string[] = []
  values.forEach((v, i) => {
    if (v === null) {
      if (current.length) runs.push(current.join(' '))
      current = []
      return
    }
    current.push(`${(i * step).toFixed(1)},${y(v).toFixed(1)}`)
  })
  if (current.length) runs.push(current.join(' '))
  const lastIdx = values.length - 1 - [...values].reverse().findIndex((v) => v !== null)
  const lastVal = values[lastIdx] as number
  const color = tone === 'good' ? 'var(--color-good)' : tone === 'bad' ? 'var(--color-bad)' : 'var(--color-ink-muted)'
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="block overflow-visible">
      {runs.map((pts, i) => pts.includes(' ')
        ? <polyline key={i} points={pts} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
        : <circle key={i} cx={pts.split(',')[0]} cy={pts.split(',')[1]} r={1.2} fill={color} />)}
      <circle cx={lastIdx * step} cy={y(lastVal)} r={2} fill={color} />
    </svg>
  )
}

/** Good/bad/neutral for a percent change, respecting which direction is bad news. */
export function deltaTone(deltaPct: number | null, polarity: MetricTrend['polarity'], minPct = 10): 'good' | 'bad' | 'neutral' {
  if (deltaPct === null || Math.abs(deltaPct) < minPct) return 'neutral'
  const up = deltaPct > 0
  return (polarity === 'higher_is_worse' ? !up : up) ? 'good' : 'bad'
}

/** "▲ 12%" with an accessible description of what it means. */
export function TrendDelta({ trend }: { trend: MetricTrend }) {
  if (trend.deltaPct === null) return <span className="text-xs text-ink-muted">New</span>
  const tone = deltaTone(trend.deltaPct, trend.polarity)
  const a = Math.abs(trend.deltaPct)
  const shown = a >= 10 ? Math.round(a) : a
  const arrow = trend.deltaPct > 0 ? '▲' : trend.deltaPct < 0 ? '▼' : '•'
  const cls = tone === 'good' ? 'text-good' : tone === 'bad' ? 'text-bad' : 'text-ink-muted'
  const words = trend.deltaPct === 0 ? 'unchanged from last week' : `${trend.deltaPct > 0 ? 'up' : 'down'} ${shown}% from last week`
  return (
    <span className={`inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-semibold tabular-nums ${cls}`} title={words}>
      <span aria-hidden="true">{arrow}</span>
      <span aria-hidden="true">{shown}%</span>
      <span className="sr-only">{words}</span>
    </span>
  )
}
