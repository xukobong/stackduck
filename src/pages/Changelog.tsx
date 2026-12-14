import { Link } from 'react-router-dom'
import PageShell from '../components/PageShell'
import { Check } from '../components/icons'

const ENTRIES: Array<{ version: string; date: string; items: string[] }> = [
  {
    version: 'Initial release',
    date: 'September 2026',
    items: [
      'Portfolio home with project cards, health colors, search, and filters',
      'Project detail: inline-editable catalog, connectors, metric charts',
      'Connectors: Firebase, Stripe, Supabase, Sentry, GitHub Actions, PostHog, Better Stack, Vercel, and signed webhooks',
      'Email, Google, and GitHub sign-in with consent records',
      'Connection guides, docs, and this changelog',
    ],
  },
]

/** Reverse-chronological changelog. Maintained going forward, not backfilled. */
export default function Changelog() {
  return (
    <PageShell
      active="changelog"
      eyebrow="Release notes"
      title={<>What <span>changed.</span></>}
      lede="Every release, newest first. Short on purpose."
    >
      <div className="pg-log">
        {ENTRIES.map((e, i) => (
          <article key={e.version} className="pg-card">
            <header className="pg-rel-hd">
              <h2>{e.version}</h2>
              <span className="flex items-center gap-2">
                {i === 0 && <span className="pg-pill live">Latest</span>}
                <time className="pg-pill">{e.date}</time>
              </span>
            </header>
            <ul className="pg-ticks">
              {e.items.map((item) => <li key={item}><Check size={16} aria-hidden="true" />{item}</li>)}
            </ul>
          </article>
        ))}
        <p className="text-center text-[15px] text-ink-muted">
          Want something in the next one? <Link to="/feedback" className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-current">Tell us</Link>.
        </p>
      </div>
    </PageShell>
  )
}
