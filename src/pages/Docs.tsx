import PortfolioCta from '../components/PortfolioCta'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight, Activity, Folder, PlugZap } from '../components/icons'
import { Code, Step } from '../components/ConnectDocs'
import IntegrationLogo from '../components/IntegrationLogo'
import PageShell, { PageCta, SectionHead } from '../components/PageShell'

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details>
      <summary>{q}</summary>
      <div className="pg-ans">{children}</div>
    </details>
  )
}

const CONCEPTS = [
  {
    Icon: Folder,
    title: 'Project',
    tag: 'Your catalog entry',
    body: "A project is the thing you run: a name plus whatever context you care about, such as description, stack tags, repo and live links, and environment. Only the name is required. The catalog never gates monitoring; it's the label everything else hangs off.",
  },
  {
    Icon: PlugZap,
    title: 'Connector',
    tag: 'How data gets in',
    body: "A connector authenticates against one of your backends and translates what it finds into a common shape. Poll connectors fetch on a schedule; push connectors (generic webhook and Stripe events) receive data your systems send. Each one reports its own status: receiving updates, having trouble, or waiting for first data.",
  },
  {
    Icon: Activity,
    title: 'Metric',
    tag: 'What you actually read',
    body: 'Every data point lands in one of five buckets: users, errors, revenue, uptime, or custom. Points are stored individually in a time-series store and rolled up into daily aggregates when you read them, which is why a year of charts loads as fast as a week.',
  },
]

const CONNECTORS: Array<{ name: string; body: string; to?: string; link?: string }> = [
  { name: 'Firebase', body: 'Paste a service-account key. Stackduck checks the connection immediately, then polls user and error metrics on a schedule. Works best with read-only keys.', to: '/docs/connect/firebase', link: 'Key guide' },
  { name: 'Generic webhook', body: 'For anything else: Express, Django, Rails, a cron job. We give you a URL and a signing secret; your backend signs each event and posts it.', to: '/docs/connect/webhook', link: 'Signing walkthrough' },
  { name: 'Stripe', body: 'Paste a restricted secret key and Stackduck checks it on the spot. Register the endpoint we give you for instant charge and payout events, or get nightly revenue totals instead.', to: '/docs/connect/stripe', link: 'Key guide' },
  { name: 'Supabase', body: 'Run one SQL snippet that adds a read-only counting function, then paste your project URL and public anon key. Stackduck polls user totals, signups, and 30-day active users and can read nothing else.', to: '/docs/connect/supabase', link: 'Key guide' },
  { name: 'Sentry', body: "Add an organization and project slug plus a token with project:read access. Stackduck polls the project's received error-event volume for the last 24 hours." },
  { name: 'GitHub Actions', body: 'Connect a repository and fine-grained token with read-only Actions access. Stackduck tracks workflow runs, failures, and in-progress runs over time.' },
  { name: 'PostHog', body: 'Enter your project ID, region, and a project-scoped personal API key. Stackduck reads 30-day active users and 24-hour event volume.' },
  { name: 'Better Stack', body: 'Match an existing monitor by URL using a read-only Uptime API token. Stackduck records its current availability on each poll.' },
  { name: 'Vercel', body: 'Provide a scoped access token and project ID (plus team ID for team projects). Stackduck tracks ready, active, and failed deployments from the last 24 hours.' },
]

const TOC = [
  ['get-started', 'Get started'],
  ['concepts', 'Concepts'],
  ['quickstart', 'Quickstart'],
  ['connectors', 'Connectors'],
  ['self-hosting', 'Self-hosting'],
  ['faq', 'Questions'],
] as const

/** Full documentation: concepts, quickstart, connectors, self-hosting, FAQ. */
export default function Docs() {
  // Client-side hash links (e.g. /docs#quickstart) don't auto-scroll under
  // plain routing, so scroll to the anchor on arrival.
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) {
      try { document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView() } catch { /* Ignore invalid fragments. */ }
    }
  }, [hash])

  return (
    <PageShell
      active="docs"
      width="wide"
      eyebrow="Documentation"
      title={<>A guide to{' '}<br /><span>your portfolio.</span></>}
      lede="Learn the monitoring workflow, connect a source, or set up your own deployment."
    >
      <div className="pg-toc">
        <nav aria-label="On this page">
          {TOC.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
        </nav>
      </div>

      <section id="get-started" className="pg-anchor pg-grid two mx-auto max-w-[960px]">
        <div className="pg-card">
          <p className="pg-step">Hosted</p>
          <h3 className="mt-3 text-[22px]">Use this app</h3>
          <p>Create an account, name a project, and connect a source. Your overview shows health, metric trends, and when data last arrived.</p>
          <div className="mt-6"><PortfolioCta /></div>
        </div>
        <div className="pg-card">
          <p className="pg-step">Self-hosted</p>
          <h3 className="mt-3 text-[22px]">Run your own copy</h3>
          <p>Set up the frontend, API, database, and secrets on your own infrastructure. The quickstart covers each part.</p>
          <a href="#quickstart" className="btn-ghost mt-6">Self-hosting quickstart</a>
        </div>
      </section>

      <section id="concepts" className="pg-sec pg-anchor mt-[clamp(56px,7vw,96px)]" aria-labelledby="concepts-heading">
        <SectionHead kicker="Core concepts" title="Three ideas, that's all" id="concepts-heading">
          Everything in Stackduck is a project, a connector, or a metric.
        </SectionHead>
        <div className="pg-grid three">
          {CONCEPTS.map(({ Icon, title, tag, body }) => (
            <div key={title} className="pg-card">
              <span className="pg-ic"><Icon size={18} aria-hidden="true" /></span>
              <h3>{title} <span className="font-normal text-ink-muted">· {tag}</span></h3>
              <p>{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="quickstart" className="pg-sec pg-anchor" aria-labelledby="quickstart-heading">
        <SectionHead kicker="Quickstart" title="Run your own copy" id="quickstart-heading">
          Everything below runs on your machine. You need Node 20+ and Docker.
        </SectionHead>
        <div className="mx-auto grid max-w-[760px] gap-5">
          <div className="pg-prose">
            <p>Stackduck has two halves with separate prerequisites. Set up the one you need, or both:</p>
            <ul>
              <li><strong>API backend (NestJS + Postgres/TimescaleDB).</strong> Owns auth, connectors, metrics, and alerts. It needs no cloud account: Docker Compose provisions its database locally.</li>
              <li><strong>Frontend (React).</strong> Talks to the API over REST. Point it at the backend's URL.</li>
            </ul>
          </div>
          <Code>{`npx degit xukobong/stackduck my-stackduck
cd my-stackduck`}</Code>
          <p className="pg-prose"><strong>API backend:</strong> from <code>backend/</code>, install, configure, and start the database and server. The example file tells you how to generate each secret.</p>
          <Code label="backend/">{`cd backend
npm install
cp .env.example .env   # fill in JWT + encryption secrets
docker compose -f docker-compose.yml up -d   # Postgres/TimescaleDB
npm run start:dev   # API on :3001, /v1/health`}</Code>
          <p className="pg-prose"><strong>Frontend:</strong> from the repo root, point the app at the API and start it.</p>
          <Code label="web/">{`npm install
cp .env.example .env   # VITE_API_BASE=http://localhost:3001
npm run dev   # the whole UI against your local API`}</Code>

          <h3 className="mt-10 text-center text-[clamp(24px,2.4vw,30px)] font-bold tracking-[-0.04em]">Your first project</h3>
          <div className="mt-2 flex flex-col gap-6">
            <Step n="1" title="Add your project">
              <p>Give it a name; that's all it takes. Add descriptions, links, and tags whenever you like. Nothing here gates the monitoring.</p>
            </Step>
            <Step n="2" title="Connect live data">
              <p>
                Pick a connector right after creating the project, or any time later from its page. Stackduck verifies access
                and polls on a schedule (hourly on Free, every 5 minutes on Pro; Stripe revenue reconciliation runs nightly).
                Any other backend can push signed events to a unique URL we generate for you.
              </p>
            </Step>
            <Step n="3" title="Read the portfolio">
              <p>
                Your home page becomes the morning check: every project color-coded by health, key numbers on the front.
                Click through for charts and history. Save threshold rules that are evaluated every few minutes and notify
                you when they trip.
              </p>
            </Step>
          </div>
        </div>
      </section>

      <section id="connectors" className="pg-sec pg-anchor" aria-labelledby="connectors-heading">
        <SectionHead kicker="Connectors" title="Connectors at a glance" id="connectors-heading">
          Every connector asks for the least access its provider offers. <Link to="/docs/connect" className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-current">All connection guides</Link>
        </SectionHead>
        <div className="pg-grid three">
          {CONNECTORS.map((c) => (
            <div key={c.name} className="pg-card flex flex-col">
              <div className="mb-4 flex items-center gap-3">
                <IntegrationLogo name={c.name} />
                <h3>{c.name}</h3>
              </div>
              <p className="mt-0">{c.body}</p>
              {c.to && <Link to={c.to} className="pg-go">{c.link} <ArrowRight size={15} aria-hidden="true" /></Link>}
            </div>
          ))}
        </div>
      </section>

      <section id="self-hosting" className="pg-sec pg-anchor" aria-labelledby="self-heading">
        <SectionHead kicker="Open source" title="Self-hosting & contributing" id="self-heading" />
        <div className="pg-prose mx-auto max-w-[720px]">
          <p>
            Stackduck is MIT licensed and lives at{' '}
            <a href="https://github.com/xukobong/stackduck" target="_blank" rel="noreferrer">github.com/xukobong/stackduck</a>.
            To run your own copy, follow the <a href="#quickstart">Quickstart</a> above. Scheduled polling and alert evaluation
            run as cron jobs inside the API in <code>backend/</code>, backed by Postgres/TimescaleDB; see{' '}
            <code>backend/RAILWAY.md</code> for hosting. The API contract lives in <code>docs/archive/API_CONTRACT.md</code> and
            every open question gets logged in <code>docs/DECISIONS.md</code>.
          </p>
          <p>
            Bugs and ideas belong in{' '}
            <a href="https://github.com/xukobong/stackduck/issues" target="_blank" rel="noreferrer">GitHub Issues</a>, and
            pull requests are welcome. A new connector is one provider file in <code>backend/src/connectors/providers/</code>{' '}
            plus a card in the Add flow; the existing providers are the template.
          </p>
        </div>
      </section>

      <section id="faq" className="pg-sec pg-anchor" aria-labelledby="faq-heading">
        <SectionHead kicker="Good to know" title="Questions" id="faq-heading" />
        <div className="pg-faq">
          <Faq q="Do I have to change my project code?">
            <p>For Firebase: no. For other backends: a few lines to sign and post events to your ingest URL. No agents, no SDKs to install.</p>
          </Faq>
          <Faq q="What happens to the keys I paste in?">
            <p>Secrets are encrypted with AES-256-GCM before they reach the database, and the API never returns them or writes them to logs. Rotate a key any time if you're unsure.</p>
          </Faq>
          <Faq q="Can I track projects for clients or a team?">
            <p>Accounts are single-owner right now: your projects, your logins. Sharing comes later.</p>
          </Faq>
          <Faq q="How much does it cost?">
            <p>Everything is free during early access. See <Link to="/pricing" className="font-semibold text-ink underline underline-offset-4">Pricing</Link> for the plain version.</p>
          </Faq>
        </div>
      </section>

      <PageCta title="Ready when you are" actions={<PortfolioCta />}>Connect your first project in a few minutes.</PageCta>
    </PageShell>
  )
}
