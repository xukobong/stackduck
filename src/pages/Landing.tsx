import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Mail, PlugZap, Radar } from 'lucide-react'
import SiteNav from '../components/SiteNav'
import SiteFooter from '../components/SiteFooter'
import PortfolioCta from '../components/PortfolioCta'
import IntegrationLogo from '../components/IntegrationLogo'
import ProductView from '../components/landing/ProductView'
import DigestEmail from '../components/landing/DigestEmail'
import { CONNECTORS, CONNECTOR_ORDER, COMING_SOON } from '../lib/connectors'
import { DEFAULT_LIMITS, FALLBACK_PRICES, getPlans, type PlanLimits } from '../lib/billing'

/** Category shown next to each source name: what it tells you, not its vendor type. */
const SOURCE_KIND: Record<string, string> = {
  firebase: 'Database', supabase: 'Database', stripe: 'Revenue', sentry: 'Errors', 'github-actions': 'CI',
  vercel: 'Deploys', posthog: 'Analytics', betterstack: 'Uptime', 'generic-webhook': 'Webhook',
}

/** Brand sources for the hero row (the webhook isn't a brand). */
const HERO_LOGOS = CONNECTOR_ORDER.filter((t) => t !== 'generic-webhook')
const LOGO_FILE: Record<string, string> = { 'github-actions': 'githubactions' }

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-xs text-ink-muted">{children}</p>
}

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id} className="mt-3 max-w-[30ch] text-balance text-[clamp(1.625rem,3vw,2rem)] font-medium leading-tight tracking-[-0.02em]">{children}</h2>
}

function Lead({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <p className={`max-w-[40rem] text-base leading-relaxed text-ink-secondary sm:text-lg ${className}`}>{children}</p>
}

function Question({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group border-t border-line py-5">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-base font-medium marker:hidden [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden="true" className="text-xl font-normal text-ink-muted transition-transform group-open:rotate-45">+</span>
      </summary>
      <div className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-secondary">{children}</div>
    </details>
  )
}

function usePlanSummary() {
  const [state, setState] = useState<{ limits: { free: PlanLimits; pro: PlanLimits }; monthly: number; yearly: number }>({
    limits: DEFAULT_LIMITS, ...FALLBACK_PRICES,
  })
  useEffect(() => {
    let active = true
    void getPlans().then((r) => {
      if (!active) return
      const price = (p: 'monthly' | 'yearly') => r.plans.find((o) => o.period === p)?.price ?? FALLBACK_PRICES[p]
      setState({ limits: r.limits ?? DEFAULT_LIMITS, monthly: price('monthly'), yearly: price('yearly') })
    }).catch(() => { /* fallback copy stays */ })
    return () => { active = false }
  }, [])
  return state
}

const years = (days: number) => (days % 365 === 0 ? `${days / 365} year${days === 365 ? '' : 's'}` : `${days} days`)

function Plans() {
  const { limits, monthly, yearly } = usePlanSummary()
  const plans = [
    {
      name: 'Free', price: '$0', per: 'forever', pro: false,
      features: ['Unlimited projects and connectors', 'Email digest, daily or weekly', `Data refreshed every ${limits.free.pollMinutes} minutes`, `${years(limits.free.historyDays)} of history`, 'Public status page with a Stackduck badge'],
    },
    {
      name: 'Pro', price: `$${monthly.toFixed(2)}`, per: `per month, or $${yearly.toFixed(2)} a year`, pro: true,
      features: ['Everything in Free', 'Digest in Slack, Discord, or Telegram', `Data refreshed every ${limits.pro.pollMinutes} minutes`, `${years(limits.pro.historyDays)} of history`, 'Status page with your metrics, no badge'],
    },
  ]
  return (
    <div className="mt-12 grid gap-6 md:grid-cols-2">
      {plans.map((p) => (
        <div key={p.name} className={`flex flex-col gap-6 rounded-2xl border bg-canvas p-7 sm:p-8 ${p.pro ? 'border-ink' : 'border-line'}`}>
          <h3 className="text-base font-medium">{p.name}</h3>
          <p className="-mt-2 flex flex-wrap items-baseline gap-x-2.5"><span className="text-[2rem] font-medium tracking-[-0.02em]">{p.price}</span><span className="text-sm text-ink-muted">{p.per}</span></p>
          <ul className="flex flex-col gap-3">
            {p.features.map((f) => <li key={f} className="flex gap-2.5 text-sm text-ink-secondary"><Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-good" />{f}</li>)}
          </ul>
          <div className="mt-auto">{p.pro ? <Link to="/pricing" className="btn-primary">See Pro details</Link> : <PortfolioCta />}</div>
        </div>
      ))}
    </div>
  )
}

const UPTIME = Array.from({ length: 30 }, (_, i) => (i === 11 ? 'bg-butter-yellow' : i === 23 ? 'bg-coral-emphasis' : 'bg-mint-pulse'))

export default function Landing() {
  return (
    <div className="landing-page min-h-screen bg-canvas font-inter text-ink">
      <SiteNav />
      <main>
        {/* Hero: the promise, then the product itself rising out of the fold. */}
        <section aria-labelledby="hero-heading" className="border-b border-line">
          <div className="mx-auto max-w-[1240px] px-5 pt-14 sm:px-8 sm:pt-24">
            <div className="grid items-end gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-16">
              <div>
                <Eyebrow>Open source · self-host or use ours</Eyebrow>
                <h1 id="hero-heading" className="mt-5 max-w-[13ch] text-balance text-[clamp(2.5rem,5.4vw,3.75rem)] font-medium leading-[1.06] tracking-[-0.03em]">Know which of your projects needs you today</h1>
              </div>
              <div className="flex flex-col gap-6">
                <Lead>Stackduck watches users, errors, revenue, and uptime across every app you run, flags what changed, and sends you one short briefing each morning. No thresholds to tune, no dashboards to build.</Lead>
                <div className="flex flex-wrap gap-3">
                  <PortfolioCta />
                  <a href="#digest" className="btn-ghost">See the morning briefing</a>
                </div>
              </div>
            </div>

            <div className="mt-12 flex flex-wrap items-center gap-x-7 gap-y-4 sm:mt-14">
              <p className="shrink-0 text-sm text-ink-muted">Connects to</p>
              <ul className="flex flex-wrap items-center gap-x-7 gap-y-4" aria-label="Supported sources">
                {HERO_LOGOS.map((t) => (
                  <li key={t} className="landing-logo inline-flex items-center gap-2 whitespace-nowrap text-[15px] font-medium text-ink-secondary">
                    <img src={`/integrations/${LOGO_FILE[t] ?? t}.svg`} alt="" width={20} height={20} className="size-5" />
                    {CONNECTORS[t].name}
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-12 sm:mt-16"><ProductView /></div>
          </div>
        </section>

        {/* The morning briefing */}
        <section id="digest" aria-labelledby="digest-heading" className="scroll-mt-8 border-b border-line bg-surface">
          <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-24 [&>*]:min-w-0">
            <div>
              <Eyebrow>The morning briefing</Eyebrow>
              <SectionTitle id="digest-heading">One email tells you where to look</SectionTitle>
              <Lead className="mt-4">Every morning Stackduck compares each project with its own normal: signups, errors, revenue, failed deploys. You get the two or three things that moved, in plain sentences, and nothing when nothing did.</Lead>
              <ul className="mt-8 flex flex-col gap-3.5">
                {['Learns each project’s usual range, so there are no thresholds to set', 'Daily or weekly, at the hour you pick in your time zone', 'Also in Slack, Discord, or Telegram on Pro'].map((p) => (
                  <li key={p} className="flex gap-3 text-base text-ink-secondary"><span className="status-dot status-green mt-2 shrink-0" aria-hidden="true" />{p}</li>
                ))}
              </ul>
            </div>
            <DigestEmail />
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" aria-labelledby="how-heading" className="mx-auto max-w-[1240px] scroll-mt-8 px-5 py-20 sm:px-8 sm:py-28">
          <Eyebrow>How it works</Eyebrow>
          <SectionTitle id="how-heading">Set up in the time it takes to make coffee</SectionTitle>
          <ol className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              { Icon: PlugZap, title: 'Connect what you already use', text: 'Paste a read-only token or sign in with OAuth. Supabase, Stripe, Sentry, Vercel and more, per project.' },
              { Icon: Radar, title: 'Stackduck learns normal', text: 'It polls every source on a schedule and builds a baseline for every metric. No charts to configure.' },
              { Icon: Mail, title: 'Hear only what changed', text: 'A morning briefing, a portfolio sorted by what needs you, and alerts when something breaks.' },
            ].map(({ Icon, title, text }) => (
              <li key={title} className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-7">
                <Icon size={20} aria-hidden="true" />
                <h3 className="text-base font-medium">{title}</h3>
                <p className="text-sm leading-relaxed text-ink-secondary">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Sources */}
        <section aria-labelledby="sources-heading" className="border-t border-line">
          <div className="mx-auto max-w-[1240px] px-5 py-20 sm:px-8 sm:py-28">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <Eyebrow>Sources</Eyebrow>
                <SectionTitle id="sources-heading">Reads the tools your projects already run on</SectionTitle>
                <Lead className="mt-4">Read-only access. Credentials are encrypted at rest, and you can disconnect any source in one click.</Lead>
              </div>
              <Link to="/docs/connect" className="text-link inline-flex min-h-11 items-center gap-1.5 text-sm">Connection guides <ArrowRight size={14} aria-hidden="true" /></Link>
            </div>
            <ul className="mt-12 grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
              {CONNECTOR_ORDER.map((t) => {
                const c = CONNECTORS[t]
                return (
                  <li key={t} className="flex items-center gap-4 bg-surface px-6 py-5">
                    <IntegrationLogo name={t === 'generic-webhook' ? 'Webhook' : c.name} size="lg" />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-baseline gap-x-2.5"><span className="text-base font-medium">{t === 'generic-webhook' ? 'Your backend' : c.name}</span><span className="font-mono text-xs text-ink-muted">{SOURCE_KIND[t]}</span></span>
                      <span className="mt-0.5 block text-sm text-ink-secondary">{t === 'generic-webhook' ? 'Signed events, or @stackduck/track' : c.blurb.replace(/\.$/, '')}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
            <p className="mt-5 text-sm text-ink-muted">
              {COMING_SOON.filter((s) => !s.name.startsWith('More')).map((s) => s.name).join(', ').replace(/, ([^,]*)$/, ' and $1')} are next.{' '}
              <a href="https://github.com/xukobong/stackduck/issues/new" target="_blank" rel="noreferrer" className="text-link">Tell us what you need</a>.
            </p>
          </div>
        </section>

        {/* Pricing */}
        <section aria-labelledby="pricing-heading" className="border-t border-line bg-surface">
          <div className="mx-auto max-w-[1240px] px-5 py-20 sm:px-8 sm:py-28">
            <Eyebrow>Pricing</Eyebrow>
            <SectionTitle id="pricing-heading">Free for every project you have</SectionTitle>
            <Lead className="mt-4">Every connector and every alert channel on both plans. Pro is about speed and depth.</Lead>
            <Plans />
          </div>
        </section>

        {/* Questions + self-host */}
        <section aria-labelledby="questions-heading" className="border-t border-line">
          <div className="mx-auto grid max-w-[1240px] gap-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-24 [&>*]:min-w-0">
            <div>
              <Eyebrow>Questions</Eyebrow>
              <SectionTitle id="questions-heading">Fair things to ask</SectionTitle>
              <div className="mt-8 border-b border-line">
                <Question title="What can Stackduck see?"><p>Only the numbers each source reports: counts, statuses, totals. Never your users’ rows or event payloads. Each <Link to="/docs/connect" className="text-link">connection guide</Link> lists the exact permissions, and <Link to="/security" className="text-link">Security</Link> explains how credentials are stored.</p></Question>
                <Question title="Do I have to add code?"><p>No. Most sources connect with a read-only token. The signed webhook and the <code className="font-mono text-xs">@stackduck/track</code> package are there if you want custom events from your own backend.</p></Question>
                <Question title="How does it know what’s unusual?"><p>It compares each metric with its own recent history and flags values well outside that range. Small numbers are ignored, so going from 1 to 3 errors isn’t a “200% spike”.</p></Question>
                <Question title="How fresh is the data?"><p>Sources are checked every {DEFAULT_LIMITS.free.pollMinutes} minutes on Free and every {DEFAULT_LIMITS.pro.pollMinutes} minutes on Pro. Alert rules are evaluated every five minutes, and the portfolio shows when each source last reported.</p></Question>
                <Question title="Can I self-host it?"><p>Yes. Stackduck is open source under the MIT license, and the whole stack runs from one compose file. Self-hosted copies have no plan limits.</p></Question>
              </div>
            </div>
            <div className="h-fit rounded-2xl border border-line bg-surface p-7 sm:p-8">
              <h3 className="text-base font-medium">Run it yourself</h3>
              <p className="mt-3 text-sm leading-relaxed text-ink-secondary">TimescaleDB, the API, and the web app. Secrets are generated on first start, and your data stays on your server.</p>
              <pre className="mt-5 overflow-x-auto rounded-lg bg-inkwell-navy p-5 font-mono text-xs leading-6 text-paper-white"><code>{'$ git clone https://github.com/xukobong/stackduck\n$ cd stackduck\n$ docker compose up -d\n'}<span className="text-paper-white/55">{'✓ open http://localhost:8080'}</span></code></pre>
              <Link to="/docs#quickstart" className="btn-ghost mt-5">Self-hosting guide <ArrowRight size={14} aria-hidden="true" /></Link>
            </div>
          </div>
        </section>

        {/* Closing */}
        <section aria-labelledby="start-heading" className="bg-inkwell-navy text-paper-white">
          <div className="mx-auto flex max-w-[1240px] flex-col items-center px-5 py-24 text-center sm:px-8 sm:py-28">
            <span className="flex h-6 gap-[3px]" aria-hidden="true">{UPTIME.map((c, i) => <span key={i} className={`w-1 rounded-[1px] ${c}`} />)}</span>
            <h2 id="start-heading" className="mt-8 max-w-[22ch] text-[clamp(1.75rem,3.4vw,2.25rem)] font-medium leading-tight tracking-[-0.02em]">Spend tomorrow morning on the project that needs you</h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-paper-white/70 sm:text-lg">Free for unlimited projects. Connect your first source in about two minutes.</p>
            <div className="mt-8"><PortfolioCta inverse /></div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
