import { Link } from 'react-router-dom'
import { ArrowRight, Clock, Bug, MessageSquareText } from '../components/icons'
import PageShell from '../components/PageShell'

/** Support: honest solo-maintainer help page. No SLA cosplay. */
export default function Support() {
  return (
    <PageShell
      eyebrow="Support"
      title={<>Help, <span>human included.</span></>}
      lede="Stackduck is built and maintained by one person. No support tiers, no bots. Here is how to actually reach help."
    >
      <div className="pg-grid two">
        <a href="https://github.com/xukobong/stackduck/issues" target="_blank" rel="noreferrer" className="pg-card">
          <span className="pg-ic"><Bug size={18} aria-hidden="true" /></span>
          <h3>Found a bug?</h3>
          <p>GitHub Issues is the bug tracker. Include what you clicked, what you expected, and your browser. Screenshots help more than paragraphs.</p>
          <span className="pg-go">Open GitHub Issues <ArrowRight size={15} aria-hidden="true" /></span>
        </a>
        <Link to="/feedback" className="pg-card">
          <span className="pg-ic"><MessageSquareText size={18} aria-hidden="true" /></span>
          <h3>Have a question or idea?</h3>
          <p>Use the feedback form for feature ideas, confusing copy, or anything that does not need a public issue. No account needed.</p>
          <span className="pg-go">Send feedback <ArrowRight size={15} aria-hidden="true" /></span>
        </Link>
      </div>

      <div className="pg-card mx-auto mt-4 flex items-start gap-4">
        <span className="pg-ic mb-0 shrink-0"><Clock size={18} aria-hidden="true" /></span>
        <div>
          <h3>What to expect</h3>
          <p>
            Usually within a couple of days, sometimes within the hour, occasionally after a weekend. Breaking
            bugs jump the queue. There is no SLA because there is no company, just a maintainer who uses this
            daily and wants it to work.
          </p>
        </div>
      </div>

      <p className="mt-8 text-center text-[15px] text-ink-muted">
        Looking for setup help? Start with the <Link to="/docs" className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-current">documentation</Link>.
      </p>
    </PageShell>
  )
}
