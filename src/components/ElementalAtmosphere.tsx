import type { CSSProperties } from 'react'

const PARTICLES = Array.from({ length: 7 }, (_, index) => index)

/** Decorative, CSS-only elemental ambience. It never carries account or game data. */
export function ElementalAtmosphere({ element, className = '' }: { element?: string; className?: string }) {
  return <span className={`elemental-atmosphere ${className}`} data-element={element?.toLowerCase() ?? 'unknown'} aria-hidden="true">
    {PARTICLES.map((particle) => <i key={particle} style={{ '--particle-x': `${8 + particle * 13}%`, '--particle-delay': `${particle * -0.8}s`, '--particle-duration': `${6 + particle * 0.7}s` } as CSSProperties} />)}
  </span>
}
