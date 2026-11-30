/** A sample morning digest, laid out the way the real email reads. */

const FINDINGS = [
  { dot: 'status-red', project: 'Ledgerline', head: 'Errors 4× usual', tone: 'text-bad', detail: '212 Sentry events in 24h, usual is about 50. Started after the 02:14 deploy.' },
  { dot: 'status-amber', project: 'Pantry', head: 'Signups down 38%', tone: 'text-ink-secondary', detail: '31 new users yesterday, usual is about 50.' },
  { dot: 'status-green', project: 'Tidewater', head: 'Revenue up 22%', tone: 'text-good', detail: '$1,284 this week from Stripe, a new high.' },
]

export default function DigestEmail() {
  return (
    <figure className="landing-email w-full overflow-hidden rounded-2xl border border-line bg-canvas">
      <figcaption className="sr-only">Sample daily digest email</figcaption>
      <dl className="flex flex-col gap-1.5 border-b border-line px-5 py-4 text-sm sm:px-7">
        <div className="flex gap-3"><dt className="w-16 shrink-0 text-ink-muted">From</dt><dd className="min-w-0 truncate text-ink-secondary">Stackduck &lt;digest@stackduck.app&gt;</dd></div>
        <div className="flex gap-3"><dt className="w-16 shrink-0 text-ink-muted">Subject</dt><dd className="min-w-0 font-medium">Stackduck daily: 2 of 5 projects need you</dd></div>
      </dl>
      <div className="flex flex-col gap-5 px-5 py-6 sm:px-7">
        <p className="text-sm text-ink-secondary">Good morning. Here’s what changed since yesterday.</p>
        <ul className="flex flex-col gap-4">
          {FINDINGS.map((f) => (
            <li key={f.project} className="flex gap-3">
              <span className={`status-dot mt-1.5 shrink-0 ${f.dot}`} aria-hidden="true" />
              <span className="min-w-0">
                <span className="flex flex-wrap items-baseline gap-x-2"><span className="text-sm font-medium">{f.project}</span><span className={`font-mono text-xs font-medium ${f.tone}`}>{f.head}</span></span>
                <span className="mt-0.5 block text-sm text-ink-secondary">{f.detail}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-ink-muted">Quiet and healthy: Atlas, Fernweh</p>
        <span aria-hidden="true" className="inline-flex h-9 w-fit items-center rounded-lg bg-primary px-4 text-sm font-medium text-on-primary">Open your portfolio →</span>
      </div>
    </figure>
  )
}
