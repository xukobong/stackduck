import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import useMeasure from 'react-use-measure'
import SiteNav from '../components/SiteNav'
import SiteFooter from '../components/SiteFooter'
import { StackduckMark } from '../components/Logo'
import { ArrowRight, Check, Code, Copy, Globe, Mail, ShieldCheck, Webhook } from '../components/icons'
import { CONNECTORS, CONNECTOR_ORDER } from '../lib/connectors'
import { useEarlyAccess } from '../lib/plan'
import { DEFAULT_LIMITS, FALLBACK_PRICES, alertsText, withDefaults, getPlans, historyText, projectsText, refreshText, type PlanLimits } from '../lib/billing'
import { useAuthUser } from '../lib/useAuthUser'
import './landing.css'

/** Brand sources (the generic webhook isn't a brand). */
const SOURCES = CONNECTOR_ORDER.filter((t) => t !== 'generic-webhook')
const LOGO_FILE: Record<string, string> = { 'github-actions': 'githubactions' }
const logoSrc = (t: string) => `/integrations/${LOGO_FILE[t] ?? t}.svg`

const Tick = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m3 8.5 3 3 7-7" /></svg>
)

function usePlanSummary() {
  const [state, setState] = useState<{ limits: { free: PlanLimits; pro: PlanLimits }; monthly: number }>({
    limits: DEFAULT_LIMITS, monthly: FALLBACK_PRICES.monthly,
  })
  useEffect(() => {
    let active = true
    void getPlans().then((r) => {
      if (!active) return
      setState({ limits: withDefaults(r.limits), monthly: r.plans.find((o) => o.period === 'monthly')?.price ?? FALLBACK_PRICES.monthly })
    }).catch(() => { /* fallback copy stays */ })
    return () => { active = false }
  }, [])
  return state
}


/** A one-line shell command with a copy button. */
function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    void navigator.clipboard?.writeText(command).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    }).catch(() => { /* clipboard blocked: the command is still selectable */ })
  }
  return (
    <div className="cmd">
      <code className="mono"><span aria-hidden="true">$ </span>{command}</code>
      <button type="button" onClick={copy} aria-label={copied ? 'Copied' : `Copy ${command}`} title={copied ? 'Copied' : 'Copy'}>
        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      </button>
    </div>
  )
}

/** Primary call to action whose label always matches where it goes. */
function StartCta({ size = 'lg' }: { size?: 'lg' | 'md' }) {
  const user = useAuthUser()
  const cls = `btn pri ${size === 'lg' ? 'lg' : ''}`
  if (user === undefined) return <span className={cls} aria-busy="true">Start free</span>
  return <Link to={user ? '/portfolio' : '/signin?mode=signup'} className={cls}>{user ? 'Open portfolio' : 'Start free'}</Link>
}

/** Signups holding inside their usual band, then dropping below it today. */
function AnomalyChart() {
  const [ref, { width }] = useMeasure()
  const data = [44, 46, 43, 47, 45, 48, 44, 46, 47, 45, 46, 44, 38, 31]
  const H = 150, top = 10, bottom = 20, min = 25, max = 52
  const W = Math.max(width, 1)
  const x = (i: number) => (i * (W - 6)) / (data.length - 1)
  const y = (v: number) => top + (1 - (v - min) / (max - min)) * (H - top - bottom)
  const n = data.length - 1
  return (
    <div ref={ref} className="chart" role="img" aria-label="Signups staying in the usual range, then dropping below it today">
      {width > 0 && (
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          <rect x="0" y={y(49)} width={W - 6} height={y(42) - y(49)} rx="4" fill="var(--mint)" opacity=".35" />
          <text x="4" y={y(49) - 6}>usual</text>
          <line x1="0" x2={W} y1={H - bottom} y2={H - bottom} stroke="var(--line)" />
          <polyline points={data.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          <circle className="pulse" cx={x(n)} cy={y(data[n])} r="5" fill="var(--bad)" opacity=".5" />
          <circle cx={x(n)} cy={y(data[n])} r="4" fill="var(--bad)" />
          <text x="0" y={H - 4}>14 days ago</text>
          <text x={W} y={H - 4} textAnchor="end">Today</text>
        </svg>
      )}
    </div>
  )
}

/** What each connector is allowed to read (from its connect form). */
const SCOPES: Array<[keyof typeof CONNECTORS, string]> = [
  ['github-actions', 'Actions: read'],
  ['sentry', 'project:read'],
  ['posthog', 'query:read'],
  ['stripe', 'Restricted key'],
  ['supabase', 'No database key'],
]

const HISTORY: Array<[string, (i: number) => string]> = [
  ['Ledgerline', (i) => (i >= 28 ? 'a' : '')],
  ['Pantry', (i) => (i === 12 ? 'a' : '')],
  ['Atlas', (i) => (i < 6 ? 'n' : '')],
]

export default function Landing() {
  const { limits, monthly } = usePlanSummary()
  const { free, pro } = limits
  const earlyAccess = useEarlyAccess()
  return (
    <div className="lp min-h-screen">
      <SiteNav />
      <main>
        <section className="band hero" aria-labelledby="hero-heading">
          <div className="grid-bg" aria-hidden="true" />
          <div className="wrap">
            <Link className="pill" to="/changelog"><b>New</b> Alerts in Slack, Discord and Telegram <span className="arr" aria-hidden="true">›</span></Link>
            <h1 id="hero-heading">Know which of your projects needs you today</h1>
            <p className="sub">Stackduck watches users, errors, revenue and uptime across every app you run, and sends one short briefing each morning. No dashboards to build. No thresholds to tune.</p>
            <div className="ctas"><StartCta /><Link className="btn sec lg" to="/docs#quickstart">Self-host with Docker</Link></div>
            <ul className="trustline">
              <li><Tick />{earlyAccess ? 'Free during early access' : `Free for up to ${free.maxProjects ?? 3} projects`}</li>
              <li><Tick />Open source, MIT</li>
              <li><Tick />Read-only access to your tools</li>
            </ul>
            <div className="stage">
              <div className="frame">
                <div className="chrome" aria-hidden="true"><i /><i /><i /><span className="url mono">stackduck · Today</span></div>
                {(['light', 'dark'] as const).map((theme) => (
                  <picture key={theme} className={`shot shot-${theme}`}>
                    <source media="(max-width: 640px)" srcSet={`/landing/today-phone-${theme}.jpg`} width={780} height={1560} />
                    <source media="(max-width: 1100px)" srcSet={`/landing/today-tablet-${theme}.jpg`} width={2048} height={1720} />
                    <img src={`/landing/today-${theme}.jpg`} width={2880} height={1720} loading={theme === 'dark' ? 'lazy' : undefined} alt={theme === 'light' ? 'The Stackduck Today screen: a morning briefing listing which projects need attention, an error chart, and a table of projects with users, revenue, errors and 30-day history.' : ''} />
                  </picture>
                ))}
                <div className="fade" aria-hidden="true" />
              </div>
              <div className="toast" role="img" aria-label="Example Slack alert: Ledgerline error events are 4 times usual">
                <span className="ic" aria-hidden="true"><img src="/landing/slack.svg" alt="" /></span>
                <div className="t"><b>Stackduck <span className="ch">in #alerts</span></b><span className="mono">now</span></div>
                <span>Ledgerline: error events are 4× usual (212 in 24h)</span>
              </div>
            </div>
            <p className="caption">Sample projects</p>
          </div>
        </section>

        <section className="band" aria-label="Supported sources">
          <ul className="wrap logos">
            <li className="lbl">Reads from the tools you already use</li>
            {SOURCES.map((t) => <li key={t} className="logo"><img src={logoSrc(t)} alt="" width={20} height={20} />{CONNECTORS[t].name}</li>)}
          </ul>
        </section>

        <section className="band blk" id="product" aria-labelledby="product-heading">
          <div className="wrap">
            <div className="head"><p className="eyebrow">Product</p><h2 id="product-heading">Everything you need to know, nothing you have to watch</h2><p>Stackduck learns what normal looks like for each project and only speaks up when something changes.</p></div>
            <div className="bento">
              <article className="cell w2">
                <div className="txt"><h3>A briefing, not a dashboard</h3><p>One email at the hour you choose. Only what changed, with the reason and a link to fix it.</p></div>
                <div className="ui"><div className="surface">
                  <div className="mailhd"><span className="av"><StackduckMark size={18} /></span><b>Stackduck</b><span className="when mono">06:00</span><span className="subj">2 of 6 projects need you</span></div>
                  <div className="row"><span className="dot" style={{ background: 'var(--bad)' }} /><span><span className="nm">Ledgerline</span> <span className="d">Error events at 212 in 24h, usually about 50</span></span><span className="val bad mono">4× usual</span></div>
                  <div className="row"><span className="dot" style={{ background: 'var(--warn)' }} /><span><span className="nm">Fernweh</span> <span className="d">The Vercel source is failing: token expired</span></span><span className="btnmini">Reconnect</span></div>
                  <div className="row"><span className="dot" style={{ background: 'var(--good)' }} /><span><span className="nm">Tidewater</span> <span className="d">Revenue jumped 29% vs usual</span></span><span className="val good mono">+29%</span></div>
                </div></div>
              </article>
              <article className="cell">
                <div className="txt"><h3>Spots what is unusual</h3><p>A usual range for every metric, learned from its own history.</p></div>
                <div className="ui"><div className="surface"><span className="flag mono">● Signups −31%</span><AnomalyChart /></div></div>
              </article>
              <article className="cell">
                <div className="txt"><h3>Alerts where you work</h3><p>Email on every plan. Slack, Discord, Telegram and webhooks on Pro.</p></div>
                <div className="ui"><div className="surface">
                  <div className="msg"><span className="ic slack" aria-hidden="true"><img src="/landing/slack.svg" alt="" /></span><b>Slack · #alerts</b><span>Ledgerline errors are 4× usual</span></div>
                  <div className="msg"><span className="ic" style={{ background: '#5865f2' }}><img src="/landing/discord.svg" alt="" /></span><b>Discord · ops</b><span>Pantry signups dropped 31%</span></div>
                  <div className="msg"><span className="ic" style={{ background: '#26a5e4' }}><img src="/landing/telegram.svg" alt="" /></span><b>Telegram</b><span>Fernweh source is failing</span></div>
                </div></div>
              </article>
              <article className="cell">
                <div className="txt"><h3>30 days at a glance</h3><p>Which days each project reported, and when it was in trouble.</p></div>
                <div className="ui"><div className="surface" role="img" aria-label="30-day history strips for three sample projects">
                  {HISTORY.map(([name, kind]) => (
                    <div key={name} className="hrow"><b>{name}</b><div className="strip">{Array.from({ length: 30 }, (_, i) => <i key={i} className={kind(i)} />)}</div></div>
                  ))}
                  <div className="legend"><span><i style={{ background: 'var(--mint)' }} />Reported</span><span><i style={{ background: 'var(--bad)' }} />Alert</span><span><i style={{ background: 'var(--line2)' }} />No data</span></div>
                </div></div>
              </article>
              <article className="cell">
                <div className="txt"><h3>A status page to share</h3><p>Public uptime for any project, from the data you already collect.</p></div>
                <div className="ui"><div className="surface">
                  <div className="stat">
                    <div className="top"><b>Ledgerline</b><span className="ok"><span className="dot" style={{ background: 'var(--good)' }} />Operational</span></div>
                    <div className="bars" aria-hidden="true">{Array.from({ length: 45 }, (_, i) => <i key={i} className={i === 31 ? 'w' : ''} />)}</div>
                    <div className="foot mono"><span>45 days ago</span><span>99.9% uptime</span></div>
                  </div>
                  <span className="made"><StackduckMark size={13} />Made with Stackduck</span>
                </div></div>
              </article>
              <article className="cell w3">
                <div className="txt"><h3>Run it on your own server</h3><p>The whole stack in one command: Postgres, the API and the web app. Your tokens never leave your network.</p><Link className="more" to="/docs#quickstart">Self-host guide <ArrowRight size={16} aria-hidden="true" /></Link></div>
                <div className="ui"><div className="term" role="img" aria-label="Terminal: cloning Stackduck and starting it with docker compose">
                  <div className="bar"><i /><i /><i /></div>
                  <div className="l"><span className="p">$</span> git clone https://github.com/xukobong/stackduck && cd stackduck</div>
                  <div className="l"><span className="p">$</span> docker compose up -d</div>
                  <div className="l"><span className="c"> ✔ Container stackduck-db-1   Healthy</span></div>
                  <div className="l"><span className="c"> ✔ Container stackduck-api-1  Started</span></div>
                  <div className="l"><span className="c"> ✔ Container stackduck-web-1  Started</span></div>
                  <div className="l"><span className="g">Stackduck is running at http://localhost:8080</span> <span className="cursor" /></div>
                </div></div>
              </article>
            </div>
          </div>
        </section>

        <section className="band" aria-label="Stackduck in numbers">
          <dl className="wrap nums">
            <div><dt>{SOURCES.length}</dt><dd>sources, from Stripe to Sentry</dd></div>
            <div><dt>{pro.pollMinutes} min</dt><dd>data refresh on Pro</dd></div>
            <div><dt>{historyText(pro.historyDays)}</dt><dd>of history on Pro</dd></div>
            <div><dt>0</dt><dd>thresholds to set by hand</dd></div>
          </dl>
        </section>

        <section className="band blk" id="security" aria-labelledby="security-heading">
          <div className="wrap secure">
            <div className="sec-head">
              <div>
                <p className="eyebrow">Security</p>
                <h2 id="security-heading">Built to be trusted with your production keys</h2>
              </div>
              <p>Here is exactly what happens to a token after you paste it, and the code that does it. All of it is in the open-source repo, so you can check rather than trust.</p>
            </div>
            <div className="sec-big">
              <article className="scard">
                <div className="stxt"><h3>Encrypted before it is stored</h3><p>Every key is sealed with AES-256-GCM and a fresh nonce. It is never returned by the API or written to logs.</p></div>
                <figure className="code">
                  <figcaption className="p mono"><span>credentials.service.ts</span><span>MIT</span></figcaption>
                  <pre><span className="k">encrypt</span>(plaintext: string): string {'{'}{'\n'}
{'  '}<span className="k">const</span> iv = crypto.randomBytes(<span className="s">12</span>);{'\n'}
{'  '}<span className="k">const</span> cipher = crypto.createCipheriv(<span className="s">'aes-256-gcm'</span>, <span className="k">this</span>.key, iv);{'\n'}
{'  '}<span className="k">const</span> ct = Buffer.concat([cipher.update(plaintext, <span className="s">'utf8'</span>), cipher.final()]);{'\n'}
{'  '}<span className="k">const</span> tag = cipher.getAuthTag();{'\n'}
{'  '}<span className="k">return</span> `v1:${'{'}iv{'}'}:${'{'}tag{'}'}:${'{'}ct{'}'}`; <span className="cm">// base64 parts</span>{'\n'}
{'}'}</pre>
                </figure>
              </article>
              <article className="scard">
                <div className="stxt"><h3>Read-only, with the narrowest scope</h3><p>Each connector asks for the least its provider offers. Stackduck reads metrics and never writes to your tools.</p></div>
                <ul className="scopes">
                  {SCOPES.map(([t, scope]) => (
                    <li key={t}><img src={logoSrc(t)} alt="" /><b>{CONNECTORS[t].name}</b><span className="mono">{scope}</span><em>Read only</em></li>
                  ))}
                </ul>
              </article>
            </div>
            <ul className="sec-small">
              <li><Webhook size={20} aria-hidden="true" /><b>Signed webhooks</b><span>Every delivery is signature-checked. Replays older than five minutes are rejected.</span></li>
              <li><ShieldCheck size={20} aria-hidden="true" /><b>Hashed sessions</b><span>Passwords use bcrypt. Refresh tokens are stored hashed and replaced on every use.</span></li>
              <li><Globe size={20} aria-hidden="true" /><b>HTTPS only</b><span>HSTS and strict security headers on every response.</span></li>
              <li><Code size={20} aria-hidden="true" /><b>Open source</b><span>MIT licensed. Audit every line that touches a key, or host it yourself.</span></li>
            </ul>
            <Link className="sec-link" to="/security">Read the security overview <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </section>

        <section className="band blk" id="pricing" style={{ paddingTop: 0 }} aria-labelledby="pricing-heading">
          <div className="wrap">
            <div className="head"><p className="eyebrow">Pricing</p><h2 id="pricing-heading">{earlyAccess ? 'Free during early access. Pro when plans open' : `Free for your first ${free.maxProjects ?? 3} projects. Pro when you run more`}</h2>{earlyAccess && <p>Every account gets Pro for free until billing opens. The plans below are what comes after.</p>}</div>
            <div className="plans">
              <article className="plan">
                <div className="nm">Free</div>
                <div className="price">$0<small> forever</small></div>
                <p className="desc">For your first few projects. The briefing, the alerts and every connector.</p>
                <div className="viz" aria-hidden="true">
                  <div className="meter"><span>Projects</span><b className="mono">2 of {free.maxProjects ?? 3}</b><i><em style={{ width: `${(2 / (free.maxProjects ?? 3)) * 100}%` }} /></i></div>
                  <div className="meter"><span>History</span><b className="mono">{historyText(free.historyDays)}</b><i><em style={{ width: `${Math.min(100, (free.historyDays / pro.historyDays) * 100)}%` }} /></i></div>
                </div>
                <ul>
                  <li><Tick />{projectsText(free.maxProjects)}, every connector</li>
                  <li><Tick />Alerts by {alertsText(free.alertChannels).toLowerCase()}</li>
                  <li><Tick />{free.dailyDigest ? 'Daily or weekly' : 'Weekly'} email digest</li>
                  <li><Tick />Data {refreshText(free.pollMinutes)}</li>
                </ul>
                <Link className="btn sec lg" to="/signin?mode=signup">Start free</Link>
              </article>
              <article className="plan pro">
                <div className="nm">Pro <span className="tag">{earlyAccess ? 'Free in early access' : 'Most useful'}</span></div>
                <div className="price">${monthly.toFixed(2)}<small> / month</small></div>
                <p className="desc">For people running many apps. Faster data, a year of history, alerts wherever you work.</p>
                <div className="viz" aria-hidden="true">
                  <div className="chans">
                    <span className="ch"><img src="/landing/slack.svg" alt="" /></span>
                    <span className="ch" style={{ background: '#5865f2' }}><img className="w" src="/landing/discord.svg" alt="" /></span>
                    <span className="ch" style={{ background: '#26a5e4' }}><img className="w" src="/landing/telegram.svg" alt="" /></span>
                    <span className="ch"><Mail size={16} /></span>
                    <span className="ch"><Webhook size={16} /></span>
                  </div>
                  <div className="live mono"><span className="dot" />Refreshed {pro.pollMinutes} min ago</div>
                </div>
                <ul>
                  <li><Tick />{projectsText(pro.maxProjects)}</li>
                  <li><Tick />Alerts and digest in Slack, Discord, Telegram or webhook</li>
                  <li><Tick />Data {refreshText(pro.pollMinutes)}, {historyText(pro.historyDays)} of history</li>
                  <li><Tick />Public metrics on your status page, no badge</li>
                </ul>
                <Link className="btn pri lg" to="/pricing">{earlyAccess ? 'See Pro' : 'Upgrade to Pro'}</Link>
              </article>
              <article className="plan self">
                <div className="nm">Self-hosted</div>
                <div className="price">$0<small> on your server</small></div>
                <p className="desc">Every Pro feature on a machine you control. Your tokens never leave your network.</p>
                <div className="viz">
                  <CopyCommand command="docker compose up -d" />
                </div>
                <ul>
                  <li><Tick />Everything in Pro, no limits</li>
                  <li><Tick />Postgres, API and web in one compose file</li>
                  <li><Tick />MIT licensed, audit every line</li>
                </ul>
                <Link className="btn sec lg" to="/docs#quickstart">Read the self-host guide</Link>
              </article>
            </div>
          </div>
        </section>

        <section className="band blk closing" style={{ paddingTop: 0 }} aria-labelledby="closing-heading">
          <div className="wrap">
            <StackduckMark size={72} />
            <h2 id="closing-heading">Tomorrow morning, know where to look first</h2>
            <p>Connect your first project in a few minutes. It is free, and you can self-host it any time.</p>
            <div className="ctas"><StartCta /><Link className="btn sec lg" to="/docs">Read the docs</Link></div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
