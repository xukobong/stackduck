import { Link, useLocation } from 'react-router-dom'
import { BookOpen, CalendarCheck, Mail, Plus, Settings } from 'lucide-react'
import { StackduckMark } from '../Logo'
import UserMenu from '../UserMenu'
import ThemeSwitcher from '../ThemeSwitcher'
import type { BackendUser } from '../../lib/session'
import { attentionRank, projectHealth } from '../../lib/insights'
import { lastSampleAt, shortAge, usePortfolio } from '../../lib/portfolio'

function NavItem({ to, icon: Icon, label, active, meta }: { to: string; icon: typeof Mail; label: string; active?: boolean; meta?: string }) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors ${active ? 'bg-inset text-ink' : 'text-ink-secondary hover:bg-inset hover:text-ink'}`}
    >
      <Icon size={16} aria-hidden="true" className={active ? 'text-ink' : 'text-ink-muted'} />
      <span className="flex-1">{label}</span>
      {meta && <span className="font-mono text-xs text-ink-muted">{meta}</span>}
    </Link>
  )
}

/**
 * The app's left rail on wide screens: where you are, and every project with
 * its status and how fresh its data is, so a stale project is visible from
 * any page.
 */
export default function AppSidebar({ user }: { user: BackendUser }) {
  const { pathname, hash } = useLocation()
  const { entries } = usePortfolio()
  const live = (entries ?? []).filter((e) => e.project.status !== 'archived')
  const ordered = [...live].sort((a, b) => attentionRank(a) - attentionRank(b) || a.project.name.localeCompare(b.project.name))
  const needYou = live.filter((e) => attentionRank(e) <= 2).length

  return (
    <aside aria-label="Workspace" className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-r border-line bg-surface lg:flex">
      <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-4">
        <Link to="/portfolio" className="flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-ring" aria-label="Stackduck home">
          <StackduckMark size={30} />
          <span className="text-base font-semibold tracking-tight">Stackduck</span>
        </Link>
        <UserMenu user={user} />
      </div>

      <nav aria-label="App" className="flex flex-col gap-0.5 px-3 pt-2">
        <NavItem to="/portfolio" icon={CalendarCheck} label="Today" active={pathname === '/portfolio'} meta={needYou ? `${needYou} need you` : undefined} />
        <NavItem to="/projects/new" icon={Plus} label="Add project" active={pathname === '/projects/new'} />
        <NavItem to="/account#digest" icon={Mail} label="Digest" active={pathname === '/account' && hash === '#digest'} />
        <NavItem to="/account" icon={Settings} label="Settings" active={pathname === '/account' && hash !== '#digest'} />
        <NavItem to="/docs" icon={BookOpen} label="Guides" />
      </nav>

      <div className="mt-6 flex min-h-0 flex-1 flex-col">
        <p className="flex items-center justify-between px-5 pb-2 text-xs font-medium text-ink-muted">
          <span>Projects</span>
          <span className="font-mono">{entries ? live.length : ''}</span>
        </p>
        <ul className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          {entries === null && [0, 1, 2].map((i) => <li key={i} className="px-2.5 py-2"><span className="skeleton block h-4 w-3/4" /></li>)}
          {ordered.map((e) => {
            const health = projectHealth(e)
            const at = lastSampleAt(e)
            const active = pathname === `/projects/${e.project.id}`
            return (
              <li key={e.project.id}>
                <Link
                  to={`/projects/${e.project.id}`}
                  aria-current={active ? 'page' : undefined}
                  title={at ? `Last data ${new Date(at).toLocaleString()}` : 'No data yet'}
                  className={`flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors ${active ? 'bg-inset text-ink' : 'text-ink-secondary hover:bg-inset hover:text-ink'}`}
                >
                  <span className={`status-dot status-${health.tone} shrink-0`} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{e.project.name}<span className="sr-only">, {health.label}</span></span>
                  <span className="font-mono text-xs text-ink-muted"><span className="sr-only">last data </span>{shortAge(at)}</span>
                </Link>
              </li>
            )
          })}
          {entries !== null && live.length === 0 && <li className="px-2.5 py-2 text-sm text-ink-muted">No projects yet</li>}
        </ul>
      </div>

      <div className="flex items-center justify-between border-t border-line px-4 py-3">
        <span className="text-xs text-ink-muted">Theme</span>
        <ThemeSwitcher />
      </div>
    </aside>
  )
}
