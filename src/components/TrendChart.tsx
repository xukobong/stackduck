import { useEffect, useId, useMemo, useRef, useState } from 'react'
import useMeasure from 'react-use-measure'
import './trend-chart.css'

export interface TrendPoint {
  /** Epoch milliseconds. */
  t: number
  /** Null breaks the line: a day without a sample is a gap, never a zero. */
  v: number | null
}

type Band = { lo: number | number[]; hi: number | number[] }

/**
 * Stackduck's line chart. Draws one metric against the band of values that
 * count as usual, marks the latest reading, and explains any point on hover
 * or with the arrow keys. It draws itself in once it scrolls into view.
 *
 * Drawn at the real pixel width so lines and labels keep their size.
 */
export default function TrendChart({
  data,
  format,
  formatTick = format,
  xLabel,
  tipLabel = xLabel,
  band,
  tone = null,
  height = 220,
  label,
  unit,
  xTicks = 4,
  callout = false,
  mark,
}: {
  data: TrendPoint[]
  format: (v: number) => string
  formatTick?: (v: number) => string
  xLabel: (t: number) => string
  tipLabel?: (t: number) => string
  /** Usual range: one value for the whole chart, or one per point. */
  band?: Band | null
  /** Colours the latest reading and the segment into it. */
  tone?: 'bad' | 'good' | null
  height?: number
  label: string
  /** Word after the value in the tooltip, e.g. "signups". */
  unit?: string
  xTicks?: number
  /** Keep the latest reading's note on screen when nothing is hovered. */
  callout?: boolean
  /** The reading the tone is about (default: the latest). Counters are judged on yesterday. */
  mark?: number
}) {
  const [ref, { width }] = useMeasure()
  const gid = useId().replace(/:/g, '')
  const W = Math.max(width, 1)
  const H = height
  const top = 12
  const bottom = 26
  const right = 44
  const n = data.length

  const geo = useMemo(() => {
    const at = (b: number | number[] | undefined, i: number) => (Array.isArray(b) ? b[i] : b)
    const nums = data.map((d) => d.v).filter((v): v is number => v !== null)
    const bandVals = band ? data.flatMap((_, i) => [at(band.lo, i), at(band.hi, i)]).filter((v): v is number => typeof v === 'number') : []
    let lo = Math.min(...nums, ...bandVals)
    let hi = Math.max(...nums, ...bandVals)
    if (!Number.isFinite(lo)) { lo = 0; hi = 1 }
    if (lo === hi) { lo -= 1; hi += 1 }
    const pad = (hi - lo) * 0.12
    // Counts and money never go below zero, so neither does the axis.
    const min = lo >= 0 ? Math.max(0, lo - pad) : lo - pad
    const max = hi + pad
    const ticks = niceTicks(min, max, 3)
    // Time runs left to right in proportion, so uneven samples keep their real spacing.
    const t0 = data[0]?.t ?? 0
    const t1 = data[n - 1]?.t ?? 1
    const x = (i: number) => (n <= 1 || t1 === t0 ? (W - right) / 2 : ((data[i].t - t0) / (t1 - t0)) * (W - right))
    const y = (v: number) => top + (1 - (v - min) / (max - min)) * (H - top - bottom)

    const runs: Array<Array<[number, number, number]>> = [[]]
    data.forEach((d, i) => {
      if (d.v === null) { if (runs[runs.length - 1].length) runs.push([]) } else runs[runs.length - 1].push([x(i), y(d.v), i])
    })
    const live = runs.filter((r) => r.length)
    const lastIdx = (() => { for (let i = n - 1; i >= 0; i--) if (data[i].v !== null) return i; return -1 })()
    const path = (r: Array<[number, number, number]>) => r.map(([a, b], k) => `${k ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join(' ')
    // The segment into the marked reading is drawn again on top in the tone.
    const markIdx = mark !== undefined && data[mark]?.v != null ? mark : lastIdx
    const prev = markIdx > 0 ? data[markIdx - 1]?.v : null
    const head = tone && markIdx > 0 && prev != null && data[markIdx].v != null
      ? [[x(markIdx - 1), y(prev), markIdx - 1], [x(markIdx), y(data[markIdx].v as number), markIdx]] as Array<[number, number, number]>
      : null
    const lines = live.filter((r) => r.length > 1).map(path)
    const singles = live.filter((r) => r.length === 1).map((r) => r[0])
    const areas = live.filter((r) => r.length > 1).map((r) => `${path(r)} L${r[r.length - 1][0].toFixed(1)},${H - bottom} L${r[0][0].toFixed(1)},${H - bottom} Z`)

    let bandPath: string | null = null
    if (band) {
      const pts = data.map((_, i) => [x(i), at(band.lo, i), at(band.hi, i)] as const)
      if (pts.every(([, l, h]) => typeof l === 'number' && typeof h === 'number')) {
        const upper = pts.map(([a, , h]) => `${a.toFixed(1)},${y(h as number).toFixed(1)}`)
        const lower = pts.map(([a, l]) => `${a.toFixed(1)},${y(l as number).toFixed(1)}`).reverse()
        const x1 = W - right
        bandPath = n <= 1
          ? `M0,${y(at(band.hi, 0) as number)} L${x1},${y(at(band.hi, 0) as number)} L${x1},${y(at(band.lo, 0) as number)} L0,${y(at(band.lo, 0) as number)} Z`
          : `M${upper.join(' L')} L${lower.join(' L')} Z`
      }
    }
    const bandTop = band ? at(band.hi, 0) : undefined
    // Axis labels sit on the readings nearest to evenly spaced times; repeats are dropped.
    const nearestT = (t: number) => data.reduce((best, d, i) => (Math.abs(d.t - t) < Math.abs(data[best].t - t) ? i : best), 0)
    const xIdx = n <= 1 ? [0] : Array.from(new Set(Array.from({ length: xTicks }, (_, k) => nearestT(t0 + (k * (t1 - t0)) / Math.max(xTicks - 1, 1)))))
    return { x, y, ticks, lines, singles, areas, head: head ? path(head) : null, bandPath, bandTop, lastIdx, markIdx, xIdx }
  }, [data, band, tone, mark, W, H, n, xTicks])

  const [hover, setHover] = useState<number | null>(null)
  const [seen, setSeen] = useState(false)
  const box = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const el = box.current
    if (!el || typeof IntersectionObserver === 'undefined') { setSeen(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { threshold: 0.3 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const nearest = (i: number) => {
    // Snap to the closest day that has a reading.
    for (let d = 0; d < n; d++) {
      if (data[i - d]?.v != null) return i - d
      if (data[i + d]?.v != null) return i + d
    }
    return null
  }
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - r.left
    let best = 0
    for (let i = 1; i < n; i++) if (Math.abs(geo.x(i) - px) < Math.abs(geo.x(best) - px)) best = i
    setHover(nearest(best))
  }
  const onKey = (e: React.KeyboardEvent) => {
    const cur = hover ?? geo.lastIdx
    const step = (dir: number) => { for (let i = cur + dir; i >= 0 && i < n; i += dir) if (data[i].v !== null) return i; return cur }
    const next = e.key === 'ArrowLeft' ? step(-1) : e.key === 'ArrowRight' ? step(1) : e.key === 'Home' ? nearest(0) : e.key === 'End' ? geo.lastIdx : e.key === 'Escape' ? null : undefined
    if (next === undefined) return
    e.preventDefault()
    setHover(next)
  }

  const at = hover ?? (tone ? geo.markIdx : geo.lastIdx)
  const point = at >= 0 ? data[at] : null
  const mk = geo.markIdx
  const mkv = mk >= 0 ? data[mk].v : null
  const bandAt = (i: number) => band ? [Array.isArray(band.lo) ? band.lo[i] : band.lo, Array.isArray(band.hi) ? band.hi[i] : band.hi] as const : null
  const usual = at >= 0 ? bandAt(at) : null
  const px = at >= 0 ? geo.x(at) : 0
  const py = point?.v != null ? geo.y(point.v) : 0

  return (
    <div ref={(el) => { ref(el); box.current = el }} className={`tc${seen ? ' in' : ''}${tone ? ` tc-${tone}` : ''}`}>
      {width > 0 && (
        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={label}
          tabIndex={0}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
        >
          <defs>
            <linearGradient id={`a${gid}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity=".1" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {geo.ticks.map((t) => (
            <g key={t}>
              <line className="tc-grid" x1="0" x2={W - right} y1={geo.y(t)} y2={geo.y(t)} />
              <text className="tc-tick" x={W - right + 8} y={geo.y(t) + 4}>{formatTick(t)}</text>
            </g>
          ))}
          {geo.bandPath && <path className="tc-band" d={geo.bandPath} />}
          {geo.bandPath && typeof geo.bandTop === 'number' && <text className="tc-tick tc-usual" x="4" y={geo.y(geo.bandTop) - 6}>usual</text>}
          {geo.areas.map((d, i) => <path key={i} className="tc-area" d={d} fill={`url(#a${gid})`} />)}
          {geo.lines.map((d, i) => <path key={i} className="tc-line" d={d} pathLength={1} />)}
          {geo.head && <path className="tc-line tc-head" d={geo.head} pathLength={1} />}
          {geo.singles.map(([a, b, i]) => <circle key={i} className="tc-single" cx={a} cy={b} r="2.5" />)}
          {hover !== null && <line className="tc-rule" x1={px} x2={px} y1={top} y2={H - bottom} />}
          {tone && mkv != null && <circle className="tc-ring" cx={geo.x(mk)} cy={geo.y(mkv)} r="4.5" />}
          {tone && mkv != null && <circle className="tc-dot toned" cx={geo.x(mk)} cy={geo.y(mkv)} r="4.5" />}
          {point?.v != null && !(tone && at === mk) && <circle className="tc-dot" cx={px} cy={py} r="4.5" />}
          {geo.xIdx.filter((i, k, all) => k === 0 || xLabel(data[i].t) !== xLabel(data[all[k - 1]].t)).map((i, k, all) => (
            <text key={i} className="tc-tick" x={geo.x(i)} y={H - 6} textAnchor={k === 0 && all.length > 1 ? 'start' : k === all.length - 1 ? 'end' : 'middle'}>
              {xLabel(data[i].t)}
            </text>
          ))}
        </svg>
      )}
      {width > 0 && point?.v != null && (hover !== null || callout) && (
        <div className={`tc-tip${hover !== null ? ' live' : ''}${px < W / 2 ? ' flip' : ''}${py < 64 ? ' below' : ''}`} style={{ left: px, top: py }} aria-hidden="true">
          <span>{tipLabel(point.t)}</span>
          <b>{format(point.v)}{unit ? ` ${unit}` : ''}</b>
          {usual && typeof usual[0] === 'number' && typeof usual[1] === 'number' && <span>usual {format(Math.max(0, usual[0]))}–{format(usual[1])}</span>}
        </div>
      )}
    </div>
  )
}

/** About `count` round tick values that span [min, max]. */
function niceTicks(min: number, max: number, count: number): number[] {
  const span = max - min
  if (!(span > 0)) return [min]
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Number(v.toFixed(10)))
  return out
}
