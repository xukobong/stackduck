import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Menu, X } from './icons'
import Logo from './Logo'
import UserMenu from './UserMenu'
import ThemeSwitcher from './ThemeSwitcher'
import GitHubStars from './GitHubStars'
import { useAuthUser } from '../lib/useAuthUser'

export type SiteSection = 'about' | 'docs' | 'pricing' | 'security' | 'changelog'

const LINKS: Array<{ to: string; label: string; key: SiteSection }> = [
  { to: '/about', label: 'About', key: 'about' },
  { to: '/docs', label: 'Docs', key: 'docs' },
  { to: '/pricing', label: 'Pricing', key: 'pricing' },
  { to: '/security', label: 'Security', key: 'security' },
  { to: '/changelog', label: 'Changelog', key: 'changelog' },
]

/** Public marketing nav — single instance per page (no app-chrome double nav).
 *  Signed-in users get their avatar menu here too, landing page included. */
export default function SiteNav({ active, poster = false }: { active?: SiteSection; poster?: boolean }) {
  const user = useAuthUser()
  const [mobileOpen, setMobileOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!mobileOpen) return
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setMobileOpen(false); triggerRef.current?.focus() } }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [mobileOpen])
  return (
    <nav className={`glass-nav sticky top-0 z-30 border-b border-line px-[max(5vw,16px)]${poster ? ' poster' : ''}`}>
      <div className="relative mx-auto flex h-16 max-w-[1180px] items-center gap-4 md:gap-8">
        <Logo dark={poster} />
        {/* Centred in the bar on wide screens; in the flow beside the logo below that. */}
        <div className="hidden items-center gap-6 text-sm md:flex lg:absolute lg:left-1/2 lg:-translate-x-1/2">
            {LINKS.map((l) => (
              <Link
                key={l.key}
                aria-current={active === l.key ? 'page' : undefined}
                to={l.to}
                className={`nav-link ${active === l.key ? 'nav-link-active' : ''}`}
              >
                {l.label}
              </Link>
            ))}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <GitHubStars className="hidden xl:inline-flex" />
          <ThemeSwitcher />
          {user === undefined ? (
            <span className="skeleton h-9 w-20" aria-hidden="true" />
          ) : user ? (
            <>
              <Link to="/portfolio" className="btn-ghost hidden whitespace-nowrap sm:inline-flex">
                Portfolio
              </Link>
              <UserMenu user={user} />
            </>
          ) : (
            <>
              <Link to="/signin" className="btn-ghost hidden whitespace-nowrap sm:inline-flex">
                Sign in
              </Link>
              <Link to="/signin?mode=signup" className="btn-primary whitespace-nowrap max-sm:px-3.5 max-sm:py-2.5 max-sm:text-sm">
                Start free
              </Link>
            </>
          )}
          <button
            ref={triggerRef}
            type="button"
            className="grid size-10 place-items-center rounded-lg border border-line text-ink transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring md:hidden"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            aria-controls="site-mobile-navigation"
            onClick={() => setMobileOpen((open) => !open)}
          >
            {mobileOpen ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {mobileOpen && (
        <div id="site-mobile-navigation" className="glass border-t border-line px-4 py-3 md:hidden">
          <div className="mx-auto flex max-w-[var(--page-max-width)] flex-col gap-1">
            {LINKS.map((link) => (
              <Link
                key={link.key}
                to={link.to}
                aria-current={active === link.key ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}
                className={`min-h-11 rounded-lg px-3 py-2.5 text-sm font-medium ${active === link.key ? 'bg-inset text-ink' : 'text-ink-secondary hover:bg-inset'}`}
              >
                {link.label}
              </Link>
            ))}
            {!user && (
              <Link to="/signin" onClick={() => setMobileOpen(false)} className="min-h-11 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-secondary hover:bg-inset sm:hidden">
                Sign in
              </Link>
            )}
            {user && (
              <Link to="/portfolio" onClick={() => setMobileOpen(false)} className="min-h-11 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-secondary hover:bg-inset">
                Portfolio
              </Link>
            )}
          </div>
        </div>
      )}
    </nav>
  )
}
