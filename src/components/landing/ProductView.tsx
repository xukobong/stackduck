/**
 * The portfolio screen as it looks on a normal morning, drawn with sample
 * data for the landing hero. Static on purpose: it shows the product, it
 * doesn't pretend to be it.
 */

type Tone = 'good' | 'warn' | 'bad' | 'none'

const DOT: Record<Tone, string> = {
  good: 'status-green',
  warn: 'status-amber',
  bad: 'status-red',
  none: 'status-gray',
}

const FINDINGS: Array<{ tone: Tone; project: string; text: string; change: string }> = [
  { tone: 'bad', project: 'Ledgerline', text: 'Errors at 212 in 24h. Usually around 50.', change: '4× usual' },
  { tone: 'warn', project: 'Pantry', text: 'Signups stopped reporting at 06:10. The access token was revoked.', change: 'Reconnect' },
  { tone: 'good', project: 'Tidewater', text: 'Revenue reached $1,284 this week, a new high.', change: '+22%' },
]

/** 30 days, oldest first: 1 = up, 0.5 = partial outage, 0 = down, -1 = no data. */
function days(seed: number, dips: Record<number, number> = {}): number[] {
  return Array.from({ length: 30 }, (_, i) => dips[i] ?? (seed < 0 && i < -seed ? -1 : 1))
}

const PROJECTS: Array<{
  name: string
  stack: string
  tone: Tone
  status: string
  users: string
  revenue: string
  errors: string
  errorsTone: Tone
  uptime: number[]
  uptimeText: string
}> = [
  { name: 'Ledgerline', stack: 'Next.js · Sentry', tone: 'bad', status: 'Errors spiking', users: '12,318', revenue: '$4,210', errors: '212', errorsTone: 'bad', uptime: days(1, { 28: 0.5, 29: 0.5 }), uptimeText: '99.2%' },
  { name: 'Pantry', stack: 'React · Supabase', tone: 'warn', status: 'Source failing', users: '3,460', revenue: '$1,128', errors: '9', errorsTone: 'none', uptime: days(1, { 12: 0 }), uptimeText: '99.8%' },
  { name: 'Tidewater', stack: 'Remix · Stripe', tone: 'good', status: 'Healthy', users: '8,902', revenue: '$1,284', errors: '3', errorsTone: 'none', uptime: days(1), uptimeText: '100%' },
  { name: 'Atlas', stack: 'SvelteKit · PostHog', tone: 'good', status: 'Healthy', users: '1,870', revenue: '—', errors: '0', errorsTone: 'none', uptime: days(-6), uptimeText: '100%' },
  { name: 'Fernweh', stack: 'Astro · Vercel', tone: 'good', status: 'Healthy', users: '642', revenue: '$96', errors: '1', errorsTone: 'none', uptime: days(1, { 4: 0.5 }), uptimeText: '99.9%' },
]

/** Daily signups for the briefing chart: steady, then the drop that the digest flagged. */
const SIGNUPS = [41, 44, 39, 46, 43, 48, 42, 45, 47, 44, 49, 46, 43, 31]

function UptimeStrip({ values }: { values: number[] }) {
  return (
    <span className="flex h-4 items-stretch gap-px" aria-hidden="true">
      {values.map((v, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-[1px] ${v === 1 ? 'bg-mint-pulse' : v === 0.5 ? 'bg-butter-yellow' : v === 0 ? 'bg-coral-emphasis' : 'bg-line'}`}
        />
      ))}
    </span>
  )
}

function SignupsChart() {
  const w = 280
  const h = 96
  const max = 56
  const min = 24
  const x = (i: number) => (i / (SIGNUPS.length - 1)) * w
  const y = (v: number) => h - ((v - min) / (max - min)) * h
  const line = SIGNUPS.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h + 18}`} className="block h-auto w-full" aria-hidden="true">
      {/* the usual range */}
      <rect x="0" y={y(49)} width={w} height={y(39) - y(49)} fill="var(--color-inset)" />
      <polyline points={line} fill="none" stroke="var(--color-ink)" strokeWidth="1.75" strokeLinejoin="round" />
      <circle cx={x(SIGNUPS.length - 1)} cy={y(SIGNUPS[SIGNUPS.length - 1])} r="3.5" fill="var(--color-coral-emphasis)" />
      <text x="0" y={h + 14} fontSize="10" fill="var(--color-ink-muted)">17 Nov</text>
      <text x={w} y={h + 14} fontSize="10" textAnchor="end" fill="var(--color-ink-muted)">Today</text>
    </svg>
  )
}

export default function ProductView() {
  return (
    <figure className="landing-window relative mx-auto w-full max-w-[1200px] overflow-hidden rounded-t-2xl border border-b-0 border-line bg-surface">
      <figcaption className="sr-only">
        Example portfolio with sample data: two of five projects need attention. Ledgerline errors are four times usual, Pantry’s signup source stopped reporting, and Tidewater revenue is up 22 percent.
      </figcaption>
      <div aria-hidden="true" className="pointer-events-none select-none">
        {/* window bar */}
        <div className="flex items-center gap-3 border-b border-line px-5 py-3">
          <span className="flex gap-1.5"><span className="size-2.5 rounded-full bg-line" /><span className="size-2.5 rounded-full bg-line" /><span className="size-2.5 rounded-full bg-line" /></span>
          <span className="ml-2 text-sm font-medium">Today</span>
          <span className="hidden font-mono text-xs text-ink-muted sm:inline">Mon 30 Nov · last data 4 min ago</span>
        </div>

        <div className="grid gap-px bg-line lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          {/* briefing */}
          <div className="bg-surface p-5 sm:p-6">
            <p className="text-xs text-ink-muted">What changed since yesterday</p>
            <p className="mt-1 text-lg font-medium tracking-tight">2 of 5 projects need you</p>
            <ul className="mt-4 flex flex-col gap-3">
              {FINDINGS.map((f) => (
                <li key={f.project} className="flex gap-3">
                  <span className={`status-dot mt-1.5 shrink-0 ${DOT[f.tone]}`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-sm font-medium">{f.project}</span>
                      <span className={`font-mono text-xs ${f.tone === 'bad' ? 'text-bad' : f.tone === 'good' ? 'text-good' : 'text-ink-secondary'}`}>{f.change}</span>
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-ink-secondary">{f.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {/* main chart */}
          <div className="hidden bg-surface p-5 sm:block sm:p-6">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-medium">Pantry · Signups</span>
              <span className="font-mono text-lg text-bad">31</span>
            </div>
            <p className="mb-3 text-xs text-ink-muted">Daily, last 14 days · usual 39–49</p>
            <SignupsChart />
          </div>
        </div>

        {/* projects table */}
        <div className="border-t border-line">
          <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)] gap-4 border-b border-line px-5 py-2.5 text-xs text-ink-muted sm:px-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,0.6fr)_minmax(0,1.3fr)]">
            <span>Project</span><span>Status</span><span className="text-right">Users</span>
            <span className="hidden text-right md:block">Revenue 7d</span><span className="hidden text-right md:block">Errors</span><span className="hidden md:block">Uptime, 30 days</span>
          </div>
          {PROJECTS.map((p) => (
            <div key={p.name} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)] items-center gap-4 border-b border-line px-5 py-3 last:border-b-0 sm:px-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,0.6fr)_minmax(0,1.3fr)]">
              <span className="min-w-0"><span className="block truncate text-sm font-medium">{p.name}</span><span className="block truncate text-xs text-ink-muted">{p.stack}</span></span>
              <span className="flex min-w-0 items-center gap-2 text-sm text-ink-secondary"><span className={`status-dot shrink-0 ${DOT[p.tone]}`} /><span className="truncate">{p.status}</span></span>
              <span className="text-right font-mono text-sm tabular-nums">{p.users}</span>
              <span className="hidden text-right font-mono text-sm tabular-nums md:block">{p.revenue}</span>
              <span className={`hidden text-right font-mono text-sm tabular-nums md:block ${p.errorsTone === 'bad' ? 'text-bad' : ''}`}>{p.errors}</span>
              <span className="hidden items-center gap-3 md:flex"><UptimeStrip values={p.uptime} /><span className="font-mono text-xs text-ink-muted">{p.uptimeText}</span></span>
            </div>
          ))}
        </div>
      </div>
    </figure>
  )
}
