import { Link } from 'react-router-dom'

const PAGES = [
  { to: '/license', label: 'License', key: 'license' },
  { to: '/privacy', label: 'Privacy', key: 'privacy' },
  { to: '/terms', label: 'Terms', key: 'terms' },
  { to: '/security', label: 'Security', key: 'security' },
] as const

/** Pill tabs between the legal pages; sits on the page's sky. */
export default function LegalNav({ active }: { active: (typeof PAGES)[number]['key'] }) {
  return (
    <nav aria-label="Legal pages" className="pg-tabs">
      {PAGES.map((page) => (
        <Link key={page.key} to={page.to} aria-current={active === page.key ? 'page' : undefined}>
          {page.label}
        </Link>
      ))}
    </nav>
  )
}
