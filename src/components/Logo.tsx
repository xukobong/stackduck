import { Link } from 'react-router-dom'

/**
 * The beak stack: three solid slabs, the top one pointed. Drawn in
 * currentColor so it follows the text colour in light and dark themes.
 * At 18px and below it switches to a pixel-aligned 16-unit drawing so it stays sharp.
 */
export function StackduckMark({ size = 24, className = '' }: { size?: number; className?: string }) {
  const small = size <= 18
  return (
    <svg
      width={size}
      height={size}
      viewBox={small ? '0 0 16 16' : '0 0 32 32'}
      role="img"
      aria-label="Stackduck mark"
      className={`shrink-0 ${className}`}
      fill="currentColor"
    >
      {small ? (
        <>
          <path d="M1 1h10l4 2-4 2H1z" />
          <rect x="1" y="6" width="14" height="4" />
          <rect x="1" y="11" width="14" height="4" />
        </>
      ) : (
        <>
          <path d="M3 3h19l7 3.5-7 3.5H3z" />
          <rect x="3" y="12.5" width="26" height="7" />
          <rect x="3" y="22" width="26" height="7" />
        </>
      )}
    </svg>
  )
}

/** Full lockup: mark + Inter 600 wordmark. Theme-aware via `text-ink`;
 *  pass `dark` only when the lockup sits on an explicitly dark surface. */
export function StackduckLockup({
  dark = false,
  markSize = 22,
  to = '/',
}: {
  dark?: boolean
  markSize?: number
  to?: string | null
}) {
  const inner = (
    <>
      <StackduckMark size={markSize} />
      <span className="text-[17px] font-semibold tracking-[-0.02em]">Stackduck</span>
    </>
  )
  const cls = `flex items-center gap-2 ${dark ? 'text-paper-white' : 'text-ink'}`
  if (to === null) {
    return (
      <span className={cls} aria-label="Stackduck">
        {inner}
      </span>
    )
  }
  return (
    <Link to={to} className={`${cls} rounded-lg`} aria-label="Stackduck home">
      {inner}
    </Link>
  )
}

/** Default export kept for existing call sites (App, SiteNav, SiteFooter). */
export default function Logo({ dark = false }: { dark?: boolean }) {
  return <StackduckLockup dark={dark} />
}
