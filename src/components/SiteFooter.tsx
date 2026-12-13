import { Link } from 'react-router-dom'
import Logo from './Logo'
import DiscordIcon from './DiscordIcon'
import XIcon from './XIcon'
import { Mail, Monitor, Moon, Sun } from './icons'
import { useTheme, type ThemeChoice } from '../lib/theme'

function GitHubIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 2-.27c.68 0 1.36.09 2 .27 1.53-1.03 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}

const CONTACT = 'talk2sigmoid@gmail.com'

/** Source and community links, shown as icons in the bottom row. */
const SOCIALS: Array<{
  href: string
  label: string
  Icon: (props: { size?: number }) => React.ReactElement
}> = [
  { href: 'https://github.com/xukobong/stackduck', label: 'Stackduck on GitHub', Icon: GitHubIcon },
  { href: 'https://x.com/StackduckApp', label: '@StackduckApp on X', Icon: XIcon },
  { href: 'https://discord.gg/stackduck', label: 'Stackduck on Discord', Icon: DiscordIcon },
]

type FooterLink = { to: string; label: string; external?: boolean }

const GROUPS: Array<{ title: string; links: FooterLink[] }> = [
  {
    title: 'Product',
    links: [
      { to: '/#product', label: 'Features' },
      { to: '/pricing', label: 'Pricing' },
      { to: '/security', label: 'Security' },
      { to: '/changelog', label: 'Changelog' },
    ],
  },
  {
    title: 'Open source',
    links: [
      { to: 'https://github.com/xukobong/stackduck', label: 'Source code', external: true },
      { to: '/docs#quickstart', label: 'Self-host' },
      { to: '/license', label: 'MIT License' },
      { to: 'https://github.com/xukobong/stackduck/issues', label: 'Report an issue', external: true },
    ],
  },
  {
    title: 'Developers',
    links: [
      { to: '/docs', label: 'Docs' },
      { to: '/docs/connect', label: 'Connect a source' },
      { to: '/docs/connect/webhook', label: 'Tracking SDK' },
      { to: '/llms.txt', label: 'llms.txt', external: true },
    ],
  },
  {
    title: 'Company',
    links: [
      { to: '/about', label: 'About' },
      { to: '/support', label: 'Support' },
      { to: '/feedback', label: 'Feedback' },
      { to: '/privacy', label: 'Privacy' },
      { to: '/terms', label: 'Terms' },
    ],
  },
]

const THEMES: Array<{ value: ThemeChoice; label: string; Icon: typeof Sun }> = [
  { value: 'system', label: 'System', Icon: Monitor },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
]

/** Three-way theme switch: system, light, dark. */
function ThemeSwitch() {
  const { choice, setChoice } = useTheme()
  return (
    <div role="radiogroup" aria-label="Theme" className="inline-flex items-center gap-0.5 rounded-full border border-line bg-surface p-1">
      {THEMES.map(({ value, label, Icon }) => {
        const on = choice === value
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={label}
            onClick={() => setChoice(value)}
            className={`grid size-8 place-items-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${on ? 'bg-inset text-ink shadow-[0_0_0_1px_var(--color-line)]' : 'text-ink-muted hover:text-ink'}`}
          >
            <Icon size={16} aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}

function FooterItem({ link }: { link: FooterLink }) {
  const cls = 'text-sm text-ink-secondary transition-colors duration-150 hover:text-ink'
  return link.external
    ? <a href={link.to} target={link.to.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className={cls}>{link.label}</a>
    : <Link to={link.to} className={cls}>{link.label}</Link>
}

/** Shared public footer: brand, blurb and theme switch, four link columns, then a contact row. */
export default function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto max-w-[1200px] px-5 py-14 sm:px-6 sm:py-16">
        <div className="grid gap-10 md:grid-cols-[minmax(0,1.4fr)_minmax(0,3fr)] md:gap-12">
          <div className="flex flex-col items-start gap-5">
            <Logo />
            <p className="max-w-xs text-sm leading-relaxed text-ink-secondary">
              One morning briefing for every app you run. Open source, read-only, and free to self-host.
            </p>
            <ThemeSwitch />
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4">
            {GROUPS.map((group) => (
              <nav key={group.title} aria-label={`Footer: ${group.title}`}>
                <p className="text-sm font-medium text-ink">{group.title}</p>
                <ul className="mt-4 flex flex-col gap-3">
                  {group.links.map((l) => <li key={l.label}><FooterItem link={l} /></li>)}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-muted">
            © 2026 Stackduck · <Link to="/license" className="transition-colors hover:text-ink">MIT License</Link>
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <a href={`mailto:${CONTACT}`} className="inline-flex items-center gap-2 text-sm text-ink-secondary transition-colors hover:text-ink">
              <Mail size={16} aria-hidden="true" />{CONTACT}
            </a>
            <span className="hidden h-4 w-px bg-line sm:block" aria-hidden="true" />
            <div className="flex items-center gap-1">
              {SOCIALS.map(({ href, label, Icon }) => (
                <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} title={label} className="grid size-9 place-items-center rounded-full text-ink-secondary transition-colors duration-150 hover:bg-inset hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  <Icon size={16} />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}
