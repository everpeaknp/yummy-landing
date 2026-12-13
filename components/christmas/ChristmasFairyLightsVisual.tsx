'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useTheme } from '@/hooks/useTheme'
import {
  computeGarlandLayout,
  useRopePhysics,
  type BulbColorVariant,
} from './useRopePhysics'
import styles from './fairy-lights.module.css'

export interface ChristmasFairyLightsVisualProps {
  isDocumentVisible: boolean
  prefersReducedMotion: boolean
}

const BULB_GLASS_STROKE: Record<BulbColorVariant, { dark: string; light: string }> = {
  gold: {
    dark: 'rgba(253, 224, 71, 0.55)',
    light: 'rgba(217, 119, 6, 0.52)',
  },
  champagne: {
    dark: 'rgba(254, 243, 199, 0.55)',
    light: 'rgba(180, 83, 9, 0.42)',
  },
  ice: {
    dark: 'rgba(186, 230, 253, 0.62)',
    light: 'rgba(2, 132, 199, 0.48)',
  },
}

const FILAMENT_COLOR: Record<BulbColorVariant, string> = {
  gold: '#FFFBEB',
  champagne: '#FFFFFF',
  ice: '#F0F9FF',
}

/**
 * Lazy-loaded physics-based Christmas fairy lights garland anchored below the navbar.
 * - Uses shared SVG <defs> radial gradients (zero expensive SVG blur filters).
 * - Driven by an on-demand spring-rope Verlet simulation via direct ref mutations
 *   (zero React per-frame re-renders; RAF stops completely once settled).
 * - Suspends both physics and CSS lighting animations via IntersectionObserver and
 *   Page Visibility API; disables pointer physics on touch-only devices; falls back
 *   to a refined static illuminated garland under prefers-reduced-motion.
 */
function detectTouchOnly(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return (
    window.matchMedia('(hover: none) and (pointer: coarse)').matches &&
    !window.matchMedia('(any-pointer: fine)').matches
  )
}

export default function ChristmasFairyLightsVisual({
  isDocumentVisible,
  prefersReducedMotion,
}: ChristmasFairyLightsVisualProps) {
  const { theme, mounted: themeMounted } = useTheme()
  const isDark = theme === 'dark'

  const containerRef = useRef<HTMLDivElement | null>(null)
  const wirePathRef = useRef<SVGPathElement | null>(null)
  const wireSheenRef = useRef<SVGPathElement | null>(null)
  const bulbGroupRefs = useRef<Array<SVGGElement | null>>([])

  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.clientWidth || window.innerWidth
      : 1440
  )
  const [isInViewport, setIsInViewport] = useState(true)
  const [isTouchOnly, setIsTouchOnly] = useState<boolean>(detectTouchOnly)

  // Track container width via ResizeObserver (debounced) so SVG coordinates stay 1:1 with pointer CSS pixels
  useEffect(() => {
    let timer: number | undefined
    const measure = () => {
      const next =
        containerRef.current?.clientWidth ||
        document.documentElement.clientWidth ||
        window.innerWidth
      setViewportWidth((prev) => (Math.abs(prev - next) >= 4 ? next : prev))
    }

    measure()

    const scheduleMeasure = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(measure, 160)
    }

    let ro: ResizeObserver | null = null
    if (containerRef.current && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleMeasure)
      ro.observe(containerRef.current)
    } else {
      window.addEventListener('resize', scheduleMeasure, { passive: true })
    }

    const coarseMq = window.matchMedia('(hover: none) and (pointer: coarse)')
    const anyFineMq = window.matchMedia('(any-pointer: fine)')
    const handlePointerMedia = () => {
      setIsTouchOnly(detectTouchOnly())
    }
    coarseMq.addEventListener('change', handlePointerMedia)
    anyFineMq.addEventListener('change', handlePointerMedia)

    return () => {
      window.clearTimeout(timer)
      if (ro) {
        ro.disconnect()
      } else {
        window.removeEventListener('resize', scheduleMeasure)
      }
      coarseMq.removeEventListener('change', handlePointerMedia)
      anyFineMq.removeEventListener('change', handlePointerMedia)
    }
  }, [themeMounted])

  // Suspend animations & physics when outside viewport via IntersectionObserver
  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) {
          setIsInViewport(entry.isIntersecting)
        }
      },
      { threshold: 0 }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [themeMounted])

  const layout = useMemo(() => computeGarlandLayout(viewportWidth), [viewportWidth])

  // Trim ref array cleanly whenever bulb count changes on responsive resize
  useEffect(() => {
    bulbGroupRefs.current.length = layout.bulbs.length
  }, [layout.bulbs.length])

  const physicsEnabled =
    themeMounted &&
    isDocumentVisible &&
    isInViewport &&
    !isTouchOnly &&
    !prefersReducedMotion

  useRopePhysics({
    layout,
    enabled: physicsEnabled,
    containerRef,
    wirePathRef,
    wireSheenRef,
    bulbGroupRefs,
  })

  if (!themeMounted) return null

  const isSuspended = !isDocumentVisible || !isInViewport
  const rootClasses = [
    styles.lightsLayer,
    isDark ? styles.themeDark : styles.themeLight,
    prefersReducedMotion ? styles.staticMode : '',
    isSuspended ? styles.paused : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      ref={containerRef}
      id="christmas-fairy-lights"
      aria-hidden="true"
      data-physics-active="false"
      data-bulb-count={layout.bulbs.length}
      data-reduced-motion={prefersReducedMotion ? 'true' : 'false'}
      data-touch-only={isTouchOnly ? 'true' : 'false'}
      className={rootClasses}
      style={{ height: `${layout.height}px` }}
    >
      <svg
        className={styles.lightsSvg}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        preserveAspectRatio="xMidYMin meet"
      >
        <defs>
          {/* Warm golden glass & soft radial aura */}
          <radialGradient id="fl-bulb-gold" cx="42%" cy="38%" r="65%">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="42%" stopColor="#FDE68A" />
            <stop offset="82%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#D97706" />
          </radialGradient>
          <radialGradient id="fl-halo-gold" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.95" />
            <stop offset="38%" stopColor="#F59E0B" stopOpacity="0.38" />
            <stop offset="72%" stopColor="#F59E0B" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>

          {/* Champagne glass & soft radial aura */}
          <radialGradient id="fl-bulb-champagne" cx="42%" cy="38%" r="65%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="45%" stopColor="#FEF3C7" />
            <stop offset="84%" stopColor="#FCD34D" />
            <stop offset="100%" stopColor="#EAB308" />
          </radialGradient>
          <radialGradient id="fl-halo-champagne" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.95" />
            <stop offset="38%" stopColor="#FDE68A" stopOpacity="0.34" />
            <stop offset="72%" stopColor="#FCD34D" stopOpacity="0.09" />
            <stop offset="100%" stopColor="#FCD34D" stopOpacity="0" />
          </radialGradient>

          {/* Occasional icy sky-blue glass & soft radial aura */}
          <radialGradient id="fl-bulb-ice" cx="42%" cy="38%" r="65%">
            <stop offset="0%" stopColor="#F0F9FF" />
            <stop offset="44%" stopColor="#BAE6FD" />
            <stop offset="84%" stopColor="#7DD3FC" />
            <stop offset="100%" stopColor="#38BDF8" />
          </radialGradient>
          <radialGradient id="fl-halo-ice" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.92" />
            <stop offset="38%" stopColor="#7DD3FC" stopOpacity="0.34" />
            <stop offset="72%" stopColor="#38BDF8" stopOpacity="0.09" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Smooth physics-driven garland wire */}
        <path
          ref={wirePathRef}
          d={layout.initialPath}
          className={isDark ? styles.wireDark : styles.wireLight}
        />
        <path
          ref={wireSheenRef}
          d={layout.initialPath}
          className={isDark ? styles.wireSheenDark : styles.wireSheenLight}
        />

        {/* Subtle pinned anchor clips flush with the navbar bottom border */}
        {layout.anchorIndices.map((nodeIdx) => (
          <rect
            key={`anchor-${nodeIdx}`}
            x={(layout.restX[nodeIdx] - 2.2).toFixed(1)}
            y="0"
            width="4.4"
            height="3"
            rx="1.2"
            className={isDark ? styles.anchorClipDark : styles.anchorClipLight}
          />
        ))}

        {/* Miniature tangent-aligned bulbs attached to their corresponding wire nodes */}
        {layout.bulbs.map((bulb) => {
          const bulbStyle = {
            '--twinkle-dur': `${bulb.twinkleDurationSec}s`,
            '--twinkle-delay': `${bulb.twinkleDelaySec}s`,
            '--wave-delay': `${bulb.waveDelaySec}s`,
            '--base-bright': bulb.baseBrightness,
          } as React.CSSProperties

          const glassStroke = isDark
            ? BULB_GLASS_STROKE[bulb.color].dark
            : BULB_GLASS_STROKE[bulb.color].light

          return (
            <g
              key={`bulb-${bulb.index}`}
              ref={(el) => {
                bulbGroupRefs.current[bulb.index] = el
              }}
              transform={`translate(${bulb.restX.toFixed(1)},${bulb.restY.toFixed(1)}) rotate(${bulb.restAngleDeg.toFixed(1)})`}
              style={bulbStyle}
            >
              {/* Restrained ambient halo (radial gradient, zero blur filter) */}
              <circle
                cx="0"
                cy="8.8"
                r="16"
                fill={`url(#fl-halo-${bulb.color})`}
                className={styles.bulbHalo}
              />

              {/* Occasional soft illumination wave swell */}
              <circle
                cx="0"
                cy="8.8"
                r="19"
                fill={`url(#fl-halo-${bulb.color})`}
                className={styles.bulbWave}
              />

              {/* Miniature socket cap & wire saddle */}
              <path
                d="M-2.2,-0.5 Q0,-1.6 2.2,-0.5 L1.8,1.5 L-1.8,1.5 Z"
                className={isDark ? styles.socketDark : styles.socketLight}
              />
              <path
                d="M-1.9,1.2 L1.9,1.2 L2.15,3.9 L-2.15,3.9 Z"
                className={isDark ? styles.socketDark : styles.socketLight}
              />
              <line x1="-1.3" y1="2.4" x2="1.3" y2="2.4" className={styles.socketHighlight} />

              {/* Miniature teardrop blown-glass bulb envelope */}
              <path
                d="M-1.95,3.8 C-3.25,5.1 -3.55,8.0 -2.75,10.35 C-2.05,12.1 -0.95,13.1 0,13.1 C0.95,13.1 2.05,12.1 2.75,10.35 C3.55,8.0 3.25,5.1 1.95,3.8 Z"
                fill={`url(#fl-bulb-${bulb.color})`}
                stroke={glassStroke}
                strokeWidth="0.55"
              />

              {/* Incandescent inner filament core */}
              <ellipse
                cx="0"
                cy="8.3"
                rx="1.25"
                ry="2.15"
                fill={FILAMENT_COLOR[bulb.color]}
                className={styles.bulbFilament}
              />

              {/* Subtle blown-glass specular highlight */}
              <path
                d="M-1.7,5.5 C-2.1,6.7 -2.0,8.1 -1.45,9.2"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity={isDark ? 0.65 : 0.85}
                strokeWidth="0.65"
                strokeLinecap="round"
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}
