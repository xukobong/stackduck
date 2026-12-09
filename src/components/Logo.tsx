import { Link } from 'react-router-dom'

/** Ivory 3D duck on its own, no background tile. Favicons and app icons keep the navy tile. */
export function StackduckMark({ size = 32 }: { size?: number }) {
  return <img src="/logo-mark-128.png" srcSet="/logo-mark-64.png 64w, /logo-mark-128.png 128w, /logo-mark-256.png 256w, /logo-mark-512.png 512w" sizes={`${size}px`} width={size} height={size} alt="Stackduck mark" className="logo-mark shrink-0" />
}

/** Full lockup: mark + Inter 600 wordmark. Theme-aware via `text-ink`
 *  (flips automatically under [data-theme="dark"]); pass `dark` only when the
 *  lockup sits on an explicitly dark surface regardless of page theme. */
export function StackduckLockup({
  dark = false,
  markSize = 36,
  to = '/',
}: {
  dark?: boolean
  markSize?: number
  to?: string | null
}) {
  const inner = (
    <>
      <StackduckMark size={markSize} />
      <span
        className={`font-inter text-xl font-semibold tracking-tight ${dark ? 'text-paper-white' : 'text-ink'}`}
      >
        Stackduck
      </span>
    </>
  )
  if (to === null) {
    return (
      <span className="flex items-center gap-2.5" aria-label="Stackduck">
        {inner}
      </span>
    )
  }
  return (
    <Link to={to} className="flex items-center gap-2.5 rounded-lg" aria-label="Stackduck home">
      {inner}
    </Link>
  )
}

/** Default export kept for existing call sites (App, SiteNav, SiteFooter). */
export default function Logo({ dark = false }: { dark?: boolean }) {
  return <StackduckLockup dark={dark} />
}
