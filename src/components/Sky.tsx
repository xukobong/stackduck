import { useEffect, useId, useRef } from 'react'
import './sky.css'

/**
 * Writes how far the visitor has scrolled through the first screen into
 * --day (0 to 1) on the returned element, so a dawn sky inside it can
 * brighten into morning.
 */
export function useDaylight<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let raf = 0
    const update = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        el.style.setProperty('--day', Math.min(1, window.scrollY / (window.innerHeight * 0.8)).toFixed(3))
      })
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])
  return ref
}

/** A band of soft cloud, drawn once from noise and then only moved. */
export function Clouds({ seed, tint, className }: { seed: number; tint: [number, number, number]; className: string }) {
  const id = useId().replace(/:/g, '')
  const [r, g, b] = tint
  return (
    <svg className={`clouds ${className}`} viewBox="0 0 2400 420" preserveAspectRatio="none" aria-hidden="true">
      <filter id={`c${id}`} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.0016 0.0062" numOctaves="5" seed={seed} />
        <feColorMatrix values={`0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  3.4 0 0 0 -1.55`} />
        <feGaussianBlur stdDeviation="2" />
      </filter>
      <rect width="2400" height="420" filter={`url(#c${id})`} />
    </svg>
  )
}

/**
 * The sky behind a section. Position its parent (relative, isolated); the
 * sky fills it from behind.
 *  - dawn: night stars, dawn light, a rising sun and drifting clouds.
 *  - dusk: paper fading through a sunset into night.
 *  - night: stars only.
 */
export default function Sky({ variant = 'dawn', className = '' }: { variant?: 'dawn' | 'dusk' | 'night'; className?: string }) {
  return (
    <div className={`sky sky-${variant} ${className}`} aria-hidden="true">
      <div className="night"><i className="stars a" /><i className="stars b" /></div>
      {variant === 'dawn' && <><i className="dawn" /><i className="day" /><i className="sun" /></>}
      {variant === 'dawn' && <Clouds seed={7} tint={[0.55, 0.42, 0.55]} className="far" />}
      {variant === 'dawn' && <Clouds seed={23} tint={[1, 0.8, 0.68]} className="near" />}
      {variant === 'dusk' && <Clouds seed={41} tint={[0.85, 0.55, 0.55]} className="near" />}
    </div>
  )
}
