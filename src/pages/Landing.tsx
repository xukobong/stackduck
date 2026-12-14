import { useEffect, useMemo, useRef, useState } from 'react'
import TrendChart from '../components/TrendChart'
import Sky, { useDaylight } from '../components/Sky'
import { Link } from 'react-router-dom'
import SiteNav from '../components/SiteNav'
import SiteFooter from '../components/SiteFooter'
import { StackduckMark } from '../components/Logo'
import { ArrowRight } from '../components/icons'
import { CONNECTORS, CONNECTOR_ORDER, type ConnectorType } from '../lib/connectors'
import { useAuthUser } from '../lib/useAuthUser'
import './landing.css'

const SOURCES = CONNECTOR_ORDER.filter((t) => t !== 'generic-webhook')
const LOGO_FILE: Record<string, string> = { 'github-actions': 'githubactions' }
const logoSrc = (t: string) => `/integrations/${LOGO_FILE[t] ?? t}.svg`

/** Primary call to action whose label always matches where it goes. */
function StartCta({ size = 'lg' }: { size?: 'lg' | 'md' }) {
  const user = useAuthUser()
  const cls = `btn pri ${size === 'lg' ? 'lg' : ''}`
  if (user === undefined) return <span className={cls} aria-busy="true">Start free</span>
  return <Link to={user ? '/portfolio' : '/signin?mode=signup'} className={cls}>{user ? 'Open portfolio' : 'Start free'}</Link>
}

/* ---------- Signal chart: a product-grade view of one unusual move ---------- */

// Thirty days of signups with a weekday rhythm. The usual band follows the
// rhythm, the way Stackduck learns it, and today falls well below it.
const WEEK = [2, 2, 1, 1, 0, -3, -4]
const NOISE = [1.8, -2.6, 3.1, -0.4, 2.2, 0.9, -1.7, -3.2, 1.1, 2.9, -1.3, 0.2, 3.4, -2.2, 0.7, -0.9, 2.6, -3.0, -0.5, 1.9, 0.4, -2.4, 2.8, 1.2, -1.8, 3.0, -0.6, -2.1, -1.2, 0]
const USUAL = NOISE.map((_, i) => 45 + WEEK[(i + 3) % 7])
const SIGNUPS = NOISE.map((n, i) => (i === NOISE.length - 1 ? 31 : Math.round(USUAL[i] + n)))
const SPREAD = 4.5

const DAY = 86400000
const fmtDay = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

function SignalChart() {
  const n = SIGNUPS.length
  const data = useMemo(() => {
    const today = new Date()
    today.setHours(12, 0, 0, 0)
    return SIGNUPS.map((v, i) => ({ t: today.getTime() - (n - 1 - i) * DAY, v }))
  }, [n])
  const last = data[n - 1].t
  const day = (t: number) => (t === last ? 'Today' : fmtDay(t))
  return (
    <div className="signal">
      <div className="sig-hd">
        <div className="sig-id">
          <span className="chip"><img src={logoSrc('supabase')} alt="" width={16} height={16} /></span>
          <div><b>Pantry · Signups</b><span>Daily, last 30 days</span></div>
        </div>
        <div className="sig-val">
          <b className="mono">31</b>
          <span className="delta mono">▼ 31% vs usual</span>
        </div>
      </div>
      <div className="sig-plot">
        <TrendChart
          data={data}
          band={{ lo: USUAL.map((u) => u - SPREAD), hi: USUAL.map((u) => u + SPREAD) }}
          tone="bad"
          callout
          height={260}
          format={(v) => String(Math.round(v))}
          xLabel={day}
          unit="signups"
          label="Pantry signups over 30 days. Each day sits inside its usual band, between about 38 and 54, until today, when signups fall to 31."
        />
      </div>
      <p className="sig-ft"><i />The band is this project's usual range for each weekday, learned from its own history.</p>
    </div>
  )
}

/* ---------- Closing: a countdown to the next morning briefing ---------- */

function useNextBriefing(hour = 6) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [])
  const next = new Date(now)
  next.setHours(hour, 0, 0, 0)
  if (next.getTime() <= now) next.setDate(next.getDate() + 1)
  const s = Math.floor((next.getTime() - now) / 1000)
  const pad = (v: number) => String(v).padStart(2, '0')
  return {
    clock: `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`,
    tomorrow: next.getDate() !== new Date(now).getDate(),
  }
}

function NextBriefing() {
  const { clock, tomorrow } = useNextBriefing()
  return (
    <div className="ticket" role="group" aria-label="Your next briefing">
      <div className="tk-hd"><span className="mono">Next briefing</span><span className="live mono"><i />Watching</span></div>
      <p className="tk-clock mono" aria-live="off">{clock}</p>
      <p className="tk-when">{tomorrow ? 'Tomorrow' : 'Today'} at 06:00, your time</p>
      <ul className="tk-rows">
        {[['Ledgerline', 'Errors back to usual'], ['Pantry', 'Signups recovering'], ['Atlas', 'Steady'], ['Tidewater', 'Steady']].map(([p, s]) => (
          <li key={p}><span className="pdot" /><b>{p}</b><span>{s}</span></li>
        ))}
      </ul>
      <div className="tk-ft mono"><span>Email</span><span>Slack</span><span>Discord</span><span>Telegram</span></div>
    </div>
  )
}

/* ---------- Self-host: the whole stack in one command ---------- */

const TERM: Array<[string, string]> = [
  ['cmd', 'git clone https://github.com/xukobong/stackduck && cd stackduck'],
  ['cmd', 'docker compose up -d'],
  ['ok', ' ✔ Container stackduck-db-1   Healthy'],
  ['ok', ' ✔ Container stackduck-api-1  Started'],
  ['ok', ' ✔ Container stackduck-web-1  Started'],
  ['done', 'Stackduck is running at http://localhost:8080'],
]

function SelfHost() {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect() } }, { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div className="selfhost">
      <div className="sh-txt">
        <p className="sh-kicker mono">MIT licensed · Docker</p>
        <h2 id="selfhost-heading">Run it on<br />your own server.</h2>
        <p>The whole stack in one command: Postgres, the API and the web app. Your tokens never leave your network.</p>
        <Link className="more" to="/docs#quickstart">Self-host guide <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
      <div ref={ref} className={`term${shown ? ' in' : ''}`} role="img" aria-label="Terminal: cloning Stackduck and starting it with docker compose. Stackduck is running at localhost:8080.">
        <div className="bar" aria-hidden="true"><i /><i /><i /><span className="mono">~/stackduck</span></div>
        <div className="lines mono" aria-hidden="true">
          {TERM.map(([kind, text], i) => (
            <div key={i} className={`l ${kind}`} style={{ '--i': i } as React.CSSProperties}>
              {kind === 'cmd' && <span className="p">$ </span>}{text}{kind === 'done' && <span className="cursor" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** What each connector is allowed to read (from its connect form). */
const SCOPES: Array<[ConnectorType, string]> = [
  ['github-actions', 'Actions: read'],
  ['sentry', 'project:read'],
  ['posthog', 'query:read'],
  ['stripe', 'Restricted key'],
  ['supabase', 'No database key'],
  ['vercel', 'One team, one project'],
  ['betterstack', 'Read-only Uptime token'],
]

export default function Landing() {
  const lp = useDaylight()
  return (
    <div ref={lp} className="lp min-h-screen">
      <SiteNav poster />
      <main>
        <section className="hero" aria-labelledby="hero-heading">
          <Sky className="hero-sky" />
          <div className="wrap">
            <h1 id="hero-heading">Know which of your projects{' '}<br />needs you today</h1>
            <p className="sub">Stackduck watches users, errors, revenue and uptime across every app you run, and sends one short briefing each morning.</p>
            <div className="ctas"><StartCta /><Link className="btn light lg" to="/docs#quickstart">Self-host with Docker</Link></div>
          </div>
        </section>

        <section className="showcase" aria-label="The Stackduck Today screen">
          <div className="frame">
            <div className="chrome" aria-hidden="true"><i /><i /><i /><span className="url mono">stackduck.app/today</span></div>
            <div className="screen">
              {(['light', 'dark'] as const).map((theme) => (
                <picture key={theme} className={`shot shot-${theme}`}>
                  <source media="(max-width: 640px)" srcSet={`/landing/today-phone-${theme}.jpg`} width={780} height={1560} />
                  <source media="(max-width: 1100px)" srcSet={`/landing/today-tablet-${theme}.jpg`} width={2048} height={1720} />
                  <img src={`/landing/today-${theme}.jpg`} width={2880} height={1720} loading={theme === 'dark' ? 'lazy' : undefined} alt={theme === 'light' ? 'The Stackduck Today screen: a briefing of which projects need attention, an error chart for Ledgerline, and a table of projects with users, revenue, errors and 30-day history.' : ''} />
                </picture>
              ))}
            </div>
          </div>
          <div className="toast" role="img" aria-label="Example Slack alert: Ledgerline error events are 4 times usual">
            <span className="ic" aria-hidden="true"><img src="/landing/slack.svg" alt="" /></span>
            <div className="t"><b>Stackduck <span className="ch">in #alerts</span></b><span className="mono">now</span></div>
            <span>Ledgerline: error events are 4× usual (212 in 24h)</span>
          </div>
          <p className="caption">Sample projects</p>
        </section>

        <section className="band" aria-label="Supported sources">
          <div className="wrap">
            <p className="logos-lbl">Reads from the tools you already use</p>
            <ul className="logos">
              {SOURCES.map((t) => <li key={t} className="logo"><img src={logoSrc(t)} alt="" width={20} height={20} />{CONNECTORS[t].name}</li>)}
            </ul>
          </div>
        </section>

        <section className="band pad tools" id="product" aria-labelledby="product-heading">
          <div className="wrap tools-grid">
            <div>
              <h2 id="product-heading">Nothing you<br />have to watch.</h2>
              <SignalChart />
            </div>
            <div className="list">
              <details open>
                <summary>A briefing, not a dashboard</summary>
                <p>One note at the hour you choose. Only what changed, with the reason and a link to fix it.</p>
              </details>
              <details>
                <summary>Spots what is unusual</summary>
                <p>Every metric gets a usual range, learned from its own history. Stackduck speaks up when today falls outside it.</p>
              </details>
              <details>
                <summary>Alerts where you work</summary>
                <p>Email on every plan. Slack, Discord, Telegram and webhooks on Pro.</p>
              </details>
              <details>
                <summary>30 days at a glance</summary>
                <p>Which days each project reported, and which days it was in trouble.</p>
              </details>
              <details>
                <summary>A status page to share</summary>
                <p>Public uptime for any project, from the data you already collect.</p>
              </details>
            </div>
          </div>
        </section>

        <section className="band pad" id="self-host" aria-labelledby="selfhost-heading">
          <div className="wrap"><SelfHost /></div>
        </section>

        <section className="band pad" id="security" aria-labelledby="security-heading">
          <div className="wrap">
            <div className="split-head">
              <h2 id="security-heading">Your keys<br />stay sealed.</h2>
              <p>Here is what happens to a token after you paste it, and the code that does it. All of it is in the open-source repo.</p>
            </div>
            <div className="seal">
              <figure className="code">
                <figcaption className="mono"><span>credentials.service.ts</span><span>MIT</span></figcaption>
                <pre><span className="k">encrypt</span>(plaintext: string): string {'{'}{'\n'}
{'  '}<span className="k">const</span> iv = crypto.randomBytes(<span className="s">12</span>);{'\n'}
{'  '}<span className="k">const</span> cipher = crypto.createCipheriv(<span className="s">'aes-256-gcm'</span>, <span className="k">this</span>.key, iv);{'\n'}
{'  '}<span className="k">const</span> ct = Buffer.concat([cipher.update(plaintext, <span className="s">'utf8'</span>), cipher.final()]);{'\n'}
{'  '}<span className="k">const</span> tag = cipher.getAuthTag();{'\n'}
{'  '}<span className="k">return</span> `v1:${'{'}iv{'}'}:${'{'}tag{'}'}:${'{'}ct{'}'}`;<span className="cm"> // base64 parts</span>{'\n'}
{'}'}</pre>
              </figure>
              <div className="slip">
                <div className="slip-hd">After you paste a token <small>What is kept</small></div>
                <ol>
                  <li><b>Sealed</b><span>AES-256-GCM and a fresh nonce, before it is stored.</span></li>
                  <li><b>Narrow</b><span>The least scope the provider offers. Read only.</span></li>
                  <li><b>Absent</b><span>Never returned by the API, and never written to logs.</span></li>
                </ol>
              </div>
            </div>
            <div className="scopes">
              <p className="scopes-hd">The scope each connector asks for</p>
              <ul>
                {SCOPES.map(([t, scope]) => (
                  <li key={t}>
                    <span className="chip"><img src={logoSrc(t)} alt="" width={22} height={22} /></span>
                    <span className="who"><b>{CONNECTORS[t].name}</b><span>{CONNECTORS[t].blurb}</span></span>
                    <span className="scope mono">{scope}</span>
                    <span className="ro">Read only</span>
                  </li>
                ))}
              </ul>
            </div>
            <ul className="promises">
              <li><b>Signed webhooks</b><span>Every delivery is signature-checked. Replays older than five minutes are rejected.</span></li>
              <li><b>Hashed sessions</b><span>Passwords use bcrypt. Refresh tokens are stored hashed and replaced on every use.</span></li>
              <li><b>HTTPS only</b><span>HSTS and strict security headers on every response.</span></li>
              <li><b>Open source</b><span>MIT licensed. Audit every line that touches a key, or host it yourself.</span></li>
            </ul>
            <Link className="more" to="/security">Read the security overview <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </section>

        <section className="band closing" aria-labelledby="closing-heading">
          <Sky variant="dusk" />
          <div className="wrap close-grid">
            <div className="close-txt">
              <StackduckMark size={56} />
              <h2 id="closing-heading">Tomorrow morning,<br />know where to look first</h2>
              <p>Connect your first project in a few minutes. It is free, and you can self-host it any time.</p>
              <div className="ctas"><StartCta /><Link className="btn light lg" to="/docs">Read the docs</Link></div>
            </div>
            <NextBriefing />
          </div>
        </section>
      </main>
      <SiteFooter sky="night" />
    </div>
  )
}
