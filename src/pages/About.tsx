import PortfolioCta from '../components/PortfolioCta'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, Folder, PlugZap } from '../components/icons'
import DeveloperModal from '../components/DeveloperModal'
import PageShell, { PageCta, SectionHead } from '../components/PageShell'
import { StackduckMark } from '../components/Logo'

const STORY_STEPS = [
  {
    number: '01',
    Icon: Folder,
    title: 'Give every project a home.',
    description: 'Keep its purpose, links, stack, and environment together in one catalog entry.',
  },
  {
    number: '02',
    Icon: PlugZap,
    title: 'Connect the data you need.',
    description: 'Attach a source once. Live health, users, errors, and revenue join the same project.',
  },
  {
    number: '03',
    Icon: Activity,
    title: 'Get the whole picture.',
    description: 'Scan your portfolio in one place, then open a project when you need the detail.',
  },
]

/** Why Stackduck exists - human, not corporate. */
export default function About() {
  const [devOpen, setDevOpen] = useState(false)

  return (
    <PageShell
      active="about"
      width="wide"
      eyebrow="Why Stackduck"
      title={<>Too many projects.{' '}<br /><span>Too many tabs.</span></>}
      lede="Every project you ship comes with its own admin panels. Stackduck puts them in one calm place."
      actions={<><PortfolioCta /><Link to="/docs" className="btn-ghost">How it works</Link></>}
    >
      <section className="pg-sec">
        <div className="pg-prose mx-auto max-w-[720px] text-[19px]">
          <p>
            Users over here, errors over there, revenue somewhere else entirely. With one project that's
            fine. With five, ten, fifteen, your morning becomes <strong>a tour of dashboards</strong>, most of which
            you built yourself, one copy-pasted admin page at a time.
          </p>
          <p>
            Stackduck is the fix I wanted: part Datadog for indie devs, part Backstage for solo founders. Every
            project gets one entry, what it is and where it lives, and that same entry fills with live health,
            users, and revenue once you plug in a connector. <strong>Registering a project and monitoring it are
            the same action</strong>, not two chores.
          </p>
        </div>
      </section>

      <section className="pg-sec" aria-labelledby="idea-heading">
        <SectionHead kicker="The idea" title="One entry. The full picture." id="idea-heading" />
        <div className="pg-grid three">
          {STORY_STEPS.map(({ number, Icon, title, description }) => (
            <div key={number} className="pg-card">
              <div className="flex items-start justify-between">
                <span className="pg-ic"><Icon size={18} aria-hidden="true" /></span>
                <span className="pg-step">{number}</span>
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="pg-sec" aria-labelledby="note-heading">
        <div className="pg-night mx-auto grid max-w-[960px] gap-8 md:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] md:gap-12">
          <div>
            <p className="pg-kicker">A note from the builder</p>
            <h2 id="note-heading" className="pg-h2 text-[clamp(28px,3vw,40px)]">Made for the many-things-at-once kind of builder</h2>
          </div>
          <div className="grid gap-4 text-[17px] leading-relaxed">
            <p>
              I run a lot of projects: marketplaces, sign tools, lending experiments, learning apps. Each one
              small, each one mine, each one with its own corner of the internet to check. I got tired of
              building the same little dashboard for every new idea, so I built one place for all of them.
            </p>
            <p>
              I use Stackduck every day on my own portfolio. If it saves me one morning tour of admin panels,
              it was worth building, and I think it'll do the same for anyone else running more than one thing.
            </p>
            <div className="mt-2 flex items-center gap-3 border-t border-white/10 pt-5">
              <StackduckMark size={32} />
              <button className="font-semibold text-[#f4f1ea] underline decoration-white/30 underline-offset-4 hover:decoration-white" onClick={() => setDevOpen(true)} title="About the developer">@xukobong</button>
            </div>
          </div>
        </div>
      </section>

      <PageCta title="One calm place for everything you build" actions={<PortfolioCta />}>
        Free to start. Open source, so you can run it yourself any time.
      </PageCta>
      {devOpen && <DeveloperModal onClose={() => setDevOpen(false)} />}
    </PageShell>
  )
}
