'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Container } from '@tsparticles/engine'
import Particles, { ParticlesProvider } from '@tsparticles/react'
import { useTheme } from '@/hooks/useTheme'
import { useChristmasQuality } from './christmasQuality'
import {
  buildSnowfallOptions,
  detectViewportTier,
  initChristmasSnowfallEngine,
  setSnowfallTheme,
  type ViewportTier,
} from './snowfallConfig'
import styles from './christmas-snowfall.module.css'

interface ChristmasSnowfallCanvasProps {
  isDocumentVisible: boolean
}

/**
 * Lazy-loaded tsParticles canvas module.
 * - Waits for ThemeContext mount so dark mode never double-initializes the container.
 * - Uses a stable zero-dep particlesLoaded callback so tab visibility changes never
 *   destroy/recreate the container (fixes @tsparticles/react v4 effect dependency rebuild).
 */
export default function ChristmasSnowfallCanvas({
  isDocumentVisible,
}: ChristmasSnowfallCanvasProps) {
  const { theme, mounted: themeMounted } = useTheme()
  const isDark = theme === 'dark'
  const quality = useChristmasQuality()

  const [tier, setTier] = useState<ViewportTier>(() =>
    typeof window !== 'undefined' ? detectViewportTier(window.innerWidth) : 'desktop'
  )

  const containerRef = useRef<Container | undefined>(undefined)
  const isVisibleRef = useRef(isDocumentVisible)

  useEffect(() => {
    isVisibleRef.current = isDocumentVisible
    const container = containerRef.current
    if (!container || container.destroyed) return
    if (isDocumentVisible) {
      container.play()
    } else {
      container.pause()
    }
  }, [isDocumentVisible])

  useEffect(() => {
    let resizeTimer: number | undefined
    const handleResize = () => {
      window.clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => {
        const nextTier = detectViewportTier(window.innerWidth)
        setTier((prev) => (prev === nextTier ? prev : nextTier))
      }, 260)
    }

    window.addEventListener('resize', handleResize, { passive: true })
    return () => {
      window.clearTimeout(resizeTimer)
      window.removeEventListener('resize', handleResize)
    }
  }, [])

  useEffect(() => {
    return () => {
      const container = containerRef.current
      if (container && !container.destroyed) {
        container.destroy()
      }
      containerRef.current = undefined
    }
  }, [])

  useEffect(() => {
    if (themeMounted) {
      setSnowfallTheme(isDark)
    }
  }, [isDark, themeMounted])

  const options = useMemo(
    () => buildSnowfallOptions(tier, quality),
    [tier, quality]
  )

  // Stable callback ref so @tsparticles/react never reloads container on visibility or theme change
  const handleParticlesLoaded = useCallback((container?: Container) => {
    containerRef.current = container
    if (container && !container.destroyed && !isVisibleRef.current) {
      container.pause()
    }
  }, [])

  if (!themeMounted) return null

  return (
    <div aria-hidden="true" className={styles.snowfallLayer}>
      <ParticlesProvider init={initChristmasSnowfallEngine}>
        <Particles
          id="christmas-snowfall"
          className={styles.snowfallCanvasHost}
          options={options}
          particlesLoaded={handleParticlesLoaded}
        />
      </ParticlesProvider>
    </div>
  )
}
