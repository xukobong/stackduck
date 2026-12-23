import PortfolioCta from '../components/PortfolioCta'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, UsersRound } from '../components/icons'
import PlanCards from '../components/PlanCards'
import PageShell, { PageCta, SectionHead } from '../components/PageShell'
import { useAuthUser } from '../lib/useAuthUser'
import { useEarlyAccess, usePlan } from '../lib/plan'
import { DEFAULT_LIMITS, FALLBACK_PRICES, comparisonRows, formatPrice, getPlans, startCheckout, withDefaults, type PlanOffer } from '../lib/billing'

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details>
      <summary>{q}</summary>
      <div className="pg-ans">{children}</div>
    </details>
  )
}

/** Pricing: free during early access, Pro flat-rate options, comparison, FAQ. */
export default function Pricing() {
  const navigate = useNavigate()
  const sessionUser = useAuthUser()
  const [offers, setOffers] = useState<PlanOffer[] | null>(null)
  const [teamsNote, setTeamsNote] = useState('')
  const [limits, setLimits] = useState(DEFAULT_LIMITS)
  const [catalogueError, setCatalogueError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'monthly' | 'yearly' | null>(null)

  useEffect(() => {
    setCatalogueError(false)
    setOffers(null)
    let active = true
    void getPlans().then((r) => {
      if (!active) return
      setOffers(r.plans)
      setTeamsNote(r.teamsNote)
      if (r.limits) setLimits(withDefaults(r.limits))
    }).catch(() => { if (active) { setCatalogueError(true); setOffers([]) } })
    return () => { active = false }
  }, [attempt])

  const offered = (period: 'monthly' | 'yearly') =>
    offers?.find((o) => o.period === period)?.offered ?? false
  const price = (period: 'monthly' | 'yearly') =>
    offers?.find((o) => o.period === period)?.price ?? FALLBACK_PRICES[period]

  async function upgrade(period: 'monthly' | 'yearly') {
    if (!sessionUser) {
      navigate('/signin?mode=signup')
      return
    }
    setError(null)
    setBusy(period)
    try {
      await startCheckout(period)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start checkout. Try again in a minute.')
    } finally {
      setBusy(null)
    }
  }

  const rows = comparisonRows(limits, { monthly: price('monthly'), yearly: price('yearly') })

  const free = limits.free
  const earlyAccess = useEarlyAccess()
  const plan = usePlan(Boolean(sessionUser))
  const subscribed = Boolean(sessionUser && plan?.subscription && ['trialing', 'active', 'past_due'].includes(plan.subscription.status))

  const lede = offers === null
    ? 'Checking current plan availability…'
    : catalogueError
      ? 'Plan availability is temporarily unavailable. Try again before choosing a plan.'
      : offers.some((plan) => plan.offered)
        ? 'One price per account, not per seat. Self-hosted copies have no limits at all.'
        : 'Monitoring is free during early access. Every account gets everything in Pro until billing opens.'

  return (
    <PageShell active="pricing" width="wide" eyebrow={earlyAccess ? 'Early access' : 'Pricing'} title={<>Plans for{' '}<br /><span>your portfolio.</span></>} lede={lede}>
      {catalogueError && <div role="alert" className="mb-6 flex flex-wrap items-center justify-center gap-3 text-sm"><p className="text-coral-emphasis">Couldn’t load plans.</p><button className="btn-ghost" onClick={() => setAttempt((value) => value + 1)}>Retry plans</button></div>}
      {error && <p role="alert" className="mb-6 text-center font-inter text-sm text-coral-emphasis">{error}</p>}

      <section aria-label="Plans">
        <PlanCards
          free={free}
          pro={limits.pro}
          prices={{ monthly: price('monthly'), yearly: price('yearly') }}
          earlyAccess={earlyAccess}
          periodSwitch
          proAction={(period) => {
            const isOffered = offered(period)
            if (subscribed) {
              return <Link className="pc-btn pri" to="/account">You’re on Pro · Manage</Link>
            }
            if (!isOffered && earlyAccess && offers !== null && !catalogueError) {
              return <Link className="pc-btn pri" to={sessionUser ? '/portfolio' : '/signin?mode=signup'}>{sessionUser ? 'You have Pro during early access' : 'Start free, Pro included'}</Link>
            }
            return (
              <button
                type="button"
                className="pc-btn pri"
                disabled={!isOffered || busy !== null}
                title={isOffered ? `Upgrade to Pro ${period}` : 'Coming soon: plans are not published yet'}
                onClick={() => void upgrade(period)}
              >
                {busy === period ? 'Starting…' : offers === null ? 'Checking…' : catalogueError ? 'Unavailable' : isOffered ? `Upgrade ${period}` : 'Coming soon'}
              </button>
            )
          }}
        />
      </section>

      <section className="pg-sec mt-[clamp(56px,7vw,96px)]" aria-labelledby="compare-heading">
        <SectionHead kicker="Plan details" title="Free vs Pro" id="compare-heading">
          {earlyAccess ? 'Until paid plans open, every account gets the Pro column for free.' : 'Everything in Free, with faster refresh and more room.'} Self-hosted copies have no limits at all.
        </SectionHead>
        <div className="pg-card mx-auto max-w-[820px] overflow-x-auto p-0">
          <table className="w-full min-w-[420px] border-collapse text-[15px]">
            <thead><tr className="border-b border-line">
              <th className="px-6 py-4 text-left font-medium text-ink-muted" scope="col"><span className="sr-only">Feature</span></th>
              <th className="px-6 py-4 text-center font-semibold" scope="col">Free</th>
              <th className="px-6 py-4 text-center font-semibold" scope="col">Pro</th>
            </tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.label} className="border-b border-line last:border-0">
                <th className="px-6 py-4 text-left font-medium text-ink" scope="row">{r.label}</th>
                <td className="px-6 py-4 text-center text-ink-secondary">{r.free}</td>
                <td className="px-6 py-4 text-center font-medium">{r.pro}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      <section className="pg-sec" aria-labelledby="teams-heading">
        <div className="pg-night mx-auto grid max-w-[960px] gap-8 md:grid-cols-[minmax(0,1.3fr)_minmax(220px,.7fr)] md:items-center md:gap-12">
          <div>
            <p className="pg-kicker inline-flex items-center gap-2"><UsersRound size={15} aria-hidden="true" /> Team plans</p>
            <h2 id="teams-heading" className="pg-h2 text-[clamp(28px,3vw,40px)]">More room to build together</h2>
            <p className="mt-4 max-w-xl text-[16px] leading-relaxed">
              {teamsNote || 'Teams and Enterprise plans, with shared portfolios and per-seat pricing, are coming soon.'}
            </p>
            <Link to="/feedback" className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-xl bg-paper-white px-5 text-[15px] font-semibold text-inkwell-navy transition-colors hover:bg-[#f4ead8]">
              Tell us what your team needs <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="border-t border-white/10 pt-5 md:border-l md:border-t-0 md:pl-8 md:pt-0">
            <p className="font-mono text-xs text-white/55">On the roadmap</p>
            <div className="mt-3 flex items-center justify-between gap-4 border-b border-white/10 py-3 text-[15px] text-[#f4f1ea]">
              <span>Shared portfolios</span><span className="text-xs text-white/55">Team access</span>
            </div>
            <div className="flex items-center justify-between gap-4 py-3 text-[15px] text-[#f4f1ea]">
              <span>Per-seat plans</span><span className="text-xs text-white/55">Flexible billing</span>
            </div>
          </div>
        </div>
      </section>

      <section className="pg-sec" aria-labelledby="faq-heading">
        <SectionHead kicker="Good to know" title="Questions" id="faq-heading" />
        <div className="pg-faq">
          <Faq q="When will I actually be charged?"><p>Checkout is available for published plans. Review the price and billing period in checkout before confirming payment. Plans marked Coming soon cannot be purchased.</p></Faq>
          <Faq q="What happens if I cancel Pro?"><p>You keep your account and all your data. Paid features switch off at the end of the billing period; your projects and history stay readable on the free tier.</p></Faq>
          <Faq q="Can I switch between monthly and yearly?"><p>Yes, switch anytime from the billing portal. Yearly is {formatPrice(price('yearly'))}, two months free compared with paying monthly.</p></Faq>
          <Faq q="Is self-hosting really free?"><p>Yes. Stackduck is MIT licensed. Run it on your own server with no limits and no account with us. See the <Link to="/docs#quickstart" className="font-semibold text-ink underline underline-offset-4">self-hosting quickstart</Link>.</p></Faq>
        </div>
      </section>

      <PageCta title="Start with your portfolio" actions={<PortfolioCta />}>Connect your first project in a few minutes.</PageCta>
    </PageShell>
  )
}
