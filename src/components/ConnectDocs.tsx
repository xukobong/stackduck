import PortfolioCta from './PortfolioCta'
import CopyButton from './CopyButton'
import { Link } from 'react-router-dom'
import PageShell from './PageShell'

export function Step({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[36px_minmax(0,1fr)] gap-4">
      <span className="flex size-9 items-center justify-center rounded-full bg-inkwell-navy font-mono text-sm font-medium text-paper-white dark:bg-paper-white dark:text-inkwell-navy">
        {n}
      </span>
      <div className="min-w-0 border-b border-line pb-7">
        <h3 className="mt-1.5 text-[19px] font-semibold tracking-[-0.03em]">{title}</h3>
        <div className="mt-2 flex flex-col gap-2 text-[16px] leading-relaxed text-ink-secondary">{children}</div>
      </div>
    </div>
  )
}

export function Code({ children, label = 'Terminal' }: { children: string; label?: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-inkwell-navy bg-inkwell-navy shadow-[0_18px_40px_-26px_rgb(21_27_49/.45)] dark:border-white/10">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 py-1.5 pl-4 pr-1.5">
        <span className="font-mono text-xs text-[#9aa0b0]">{label}</span>
        <span className="code-copy"><CopyButton value={children} label="Copy" /></span>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-paper-white sm:p-5"><code>{children}</code></pre>
    </div>
  )
}

export function Path({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-line bg-surface px-3 py-2.5 font-inter text-sm font-medium leading-relaxed text-ink">{children}</p>
}

export function Trouble({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-line py-5">
      <h3 className="font-inter text-body font-semibold">{title}</h3>
      <p className="mt-1 text-body-sm text-ink-muted">{children}</p>
    </div>
  )
}

/** Shared shell for the connection guide pages: sky hero, centred guide. */
export function GuideShell(props: {
  badge: string
  title: React.ReactNode
  intro: string
  children: React.ReactNode
}) {
  return (
    <PageShell
      active="docs"
      eyebrow={props.badge}
      title={props.title}
      lede={props.intro}
      below={
        <nav aria-label="Breadcrumb" className="pg-crumbs">
          <Link to="/docs">Documentation</Link>
          <span aria-hidden="true">/</span>
          <Link to="/docs/connect">Connection guides</Link>
        </nav>
      }
    >
      <div className="mx-auto max-w-[760px]">
        {props.children}
        <div className="mt-12 flex justify-center">
          <PortfolioCta />
        </div>
      </div>
    </PageShell>
  )
}
