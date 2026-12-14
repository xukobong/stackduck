import LegalNav from '../components/LegalNav'
import PageShell, { DocSection as Section } from '../components/PageShell'
import { Check, X } from '../components/icons'

const CAN = ['Use it, for anything, including commercially', 'Modify it and build on it', 'Self-host it on your own servers', 'Share copies, changed or not']
const MUST = ['Keep the copyright and license notice in copies of the code']

/** License page: plain-language MIT summary + pointer to the repo file. */
export default function License() {
  return (
    <PageShell
      width="prose"
      eyebrow="MIT License"
      title={<>Free as in <span>actually free.</span></>}
      lede="Stackduck is open source. Read every line that touches your keys, or run your own copy."
      below={<LegalNav active="license" />}
    >
      <div className="pg-doc">
        <div className="pg-grid two">
          <div className="pg-card">
            <h3>You can</h3>
            <ul className="mt-4 grid gap-2.5 text-[15px] text-ink-secondary">
              {CAN.map((item) => <li key={item} className="flex gap-2.5"><Check size={16} className="mt-1 shrink-0 text-[var(--pg-good)]" aria-hidden="true" />{item}</li>)}
            </ul>
          </div>
          <div className="pg-card">
            <h3>You must</h3>
            <ul className="mt-4 grid gap-2.5 text-[15px] text-ink-secondary">
              {MUST.map((item) => <li key={item} className="flex gap-2.5"><Check size={16} className="mt-1 shrink-0 text-[var(--pg-good)]" aria-hidden="true" />{item}</li>)}
            </ul>
            <h3 className="mt-6">There is no</h3>
            <ul className="mt-4 grid gap-2.5 text-[15px] text-ink-secondary">
              <li className="flex gap-2.5"><X size={16} className="mt-1 shrink-0 text-ink-muted" aria-hidden="true" />Warranty: the software is provided as is</li>
            </ul>
          </div>
        </div>

        <div className="mt-10">
          <Section title="In plain language">
            <p>
              Stackduck is MIT licensed. You can <strong>use it, modify it, self-host it, and build on it</strong>,
              including commercially, as long as you keep the copyright notice in copies of the code.
            </p>
            <p>
              No warranty, as open-source licenses go: the software is provided as is. Read the full text in the
              repo:{' '}
              <a href="https://github.com/xukobong/stackduck/blob/main/LICENSE" target="_blank" rel="noreferrer">LICENSE on GitHub</a>.
            </p>
          </Section>
        </div>
        <p className="pg-doc-foot">Copyright © 2026 Asterverse Integrated Solutions and Allied Services Ltd.</p>
      </div>
    </PageShell>
  )
}
