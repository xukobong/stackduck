import type { ReactNode } from 'react'
import SiteNav, { type SiteSection } from './SiteNav'
import SiteFooter from './SiteFooter'
import Sky, { useDaylight } from './Sky'
import './page.css'

/**
 * Every public page outside the landing: a short dawn sky with a centred
 * title, then a centred column of content, then the evening footer.
 *  - width: how wide the content column runs (prose 720, mid 960, wide 1180).
 */
export default function PageShell({
  active,
  eyebrow,
  title,
  lede,
  actions,
  below,
  width = 'mid',
  children,
}: {
  active?: SiteSection
  eyebrow?: ReactNode
  title: ReactNode
  lede?: ReactNode
  actions?: ReactNode
  /** Sits under the hero text, still on the sky: tabs, breadcrumbs, a meta line. */
  below?: ReactNode
  width?: 'prose' | 'mid' | 'wide'
  children?: ReactNode
}) {
  const ref = useDaylight()
  return (
    <div ref={ref} className="pg min-h-screen font-inter">
      <header className="pg-top">
        <Sky className="pg-sky" />
        <SiteNav poster active={active} />
        <div className="pg-hero">
          {eyebrow && <p className="pg-eyebrow">{eyebrow}</p>}
          <h1 className="pg-title">{title}</h1>
          {lede && <p className="pg-lede">{lede}</p>}
          {actions && <div className="pg-actions">{actions}</div>}
          {below && <div className="pg-below">{below}</div>}
        </div>
      </header>
      <main id="main-content" className={`pg-main pg-w-${width}`}>{children}</main>
      <SiteFooter />
    </div>
  )
}

/** A centred section heading: small label, large title, one line of context. */
export function SectionHead({ kicker, title, children, id }: { kicker?: string; title: ReactNode; children?: ReactNode; id?: string }) {
  return (
    <div className="pg-head">
      {kicker && <p className="pg-kicker">{kicker}</p>}
      <h2 id={id} className="pg-h2">{title}</h2>
      {children && <p className="pg-sub">{children}</p>}
    </div>
  )
}

/** A numbered section of a long document (legal pages, security). */
export function DocSection({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="pg-doc-sec">
      <h2>{title}</h2>
      <div className="pg-prose">{children}</div>
    </section>
  )
}

/** Closing call to action before the footer. */
export function PageCta({ title, children, actions }: { title: ReactNode; children?: ReactNode; actions: ReactNode }) {
  return (
    <section className="pg-cta">
      <h2 className="pg-h2">{title}</h2>
      {children && <p className="pg-sub">{children}</p>}
      <div className="pg-actions">{actions}</div>
    </section>
  )
}
