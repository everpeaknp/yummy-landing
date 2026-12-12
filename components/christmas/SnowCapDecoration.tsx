'use client'

import React, { useEffect, useRef, useState } from 'react'
import { useTheme } from '@/hooks/useTheme'
import { getChristmasQualityPreset } from './christmasQuality'
import styles from './christmas-snow.module.css'

interface ShedFlake {
  id: number
  leftPct: number
  topPx: number
  size: number
  driftX: number
  fallY: number
  durationMs: number
  delayMs: number
  opacity: number
}

const CAP_ASSETS: Record<1 | 2 | 3, string> = {
  1: '/christmas/button-snow-cap-1.webp',
  2: '/christmas/button-snow-cap-2.webp',
  3: '/christmas/button-snow-cap-3.webp',
}

export interface SnowCapDecorationProps {
  variant: 1 | 2 | 3
  capHeight: number
  bleedX: number
  liftRatio: number
  syncHoverScale: boolean
  prefersReducedMotion: boolean
  isDocumentVisible: boolean
}

/**
 * Lazy-loaded sibling overlay for CTA snow cap + hover snow-shedding interaction.
 * Never blocks or delays rendering of the underlying button; cleans up completely on unmount.
 */
export default function SnowCapDecoration({
  variant,
  capHeight,
  bleedX,
  liftRatio,
  syncHoverScale,
  prefersReducedMotion,
  isDocumentVisible,
}: SnowCapDecorationProps) {
  const { theme } = useTheme()
  const isDark = theme === 'dark'

  const anchorRef = useRef<HTMLSpanElement | null>(null)
  const [isSettling, setIsSettling] = useState(false)
  const [shedFlakes, setShedFlakes] = useState<ShedFlake[]>([])

  const nextIdRef = useRef(1)
  const lastShedAtRef = useRef(0)
  const timersRef = useRef<number[]>([])

  useEffect(() => {
    const parent = anchorRef.current?.parentElement
    if (!parent) return

    const handleMouseEnter = () => {
      if (
        prefersReducedMotion ||
        !isDocumentVisible ||
        !getChristmasQualityPreset().enableButtonSnowShed
      ) {
        return
      }

      // Throttle to prevent excessive or repeated particle bursts
      const now = Date.now()
      if (now - lastShedAtRef.current < 600) return
      lastShedAtRef.current = now

      setIsSettling(true)
      const settleTimer = window.setTimeout(() => {
        setIsSettling(false)
      }, 340)
      timersRef.current.push(settleTimer)

      const count = 7
      const burstIds: number[] = []
      const newFlakes: ShedFlake[] = Array.from({ length: count }, (_, idx) => {
        const id = nextIdRef.current++
        burstIds.push(id)
        const band = (idx + 0.5) / count
        const jitter = (Math.random() - 0.5) * 9
        return {
          id,
          leftPct: Math.min(91, Math.max(9, band * 82 + 9 + jitter)),
          topPx: Math.round(capHeight * (1 - liftRatio) * 0.4 + Math.random() * 4),
          size: Number((2.6 + Math.random() * 2.4).toFixed(1)),
          driftX: Math.round((Math.random() - 0.5) * 20),
          fallY: Math.round(24 + Math.random() * 20),
          durationMs: Math.round(640 + Math.random() * 260),
          delayMs: Math.round(Math.random() * 110),
          opacity: Number((0.72 + Math.random() * 0.24).toFixed(2)),
        }
      })

      setShedFlakes((prev) => [...prev.slice(-10), ...newFlakes])

      const cleanupTimer = window.setTimeout(() => {
        setShedFlakes((prev) => prev.filter((flake) => !burstIds.includes(flake.id)))
      }, 1050)
      timersRef.current.push(cleanupTimer)
    }

    parent.addEventListener('mouseenter', handleMouseEnter)

    return () => {
      parent.removeEventListener('mouseenter', handleMouseEnter)
      timersRef.current.forEach((id) => window.clearTimeout(id))
      timersRef.current = []
    }
  }, [prefersReducedMotion, isDocumentVisible, capHeight, liftRatio])

  const topOffset = -Math.round(capHeight * liftRatio)

  return (
    <>
      <span
        ref={anchorRef}
        aria-hidden="true"
        className={`${styles.snowCapAnchor} ${syncHoverScale ? styles.snowCapSyncScale : ''}`}
        style={{
          top: `${topOffset}px`,
          left: `${-bleedX}px`,
          right: `${-bleedX}px`,
          height: `${capHeight}px`,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={CAP_ASSETS[variant]}
          alt=""
          draggable={false}
          decoding="async"
          className={`${styles.snowCapImage} ${
            isDark ? styles.snowCapDark : styles.snowCapLight
          } ${isSettling && !prefersReducedMotion ? styles.snowCapSettling : ''}`}
        />
      </span>

      {shedFlakes.length > 0 && !prefersReducedMotion && (
        <span aria-hidden="true" className={styles.shedLayer}>
          {shedFlakes.map((flake) => (
            <span
              key={flake.id}
              className={`${styles.shedFlake} ${
                isDark ? styles.shedFlakeDark : styles.shedFlakeLight
              }`}
              style={
                {
                  left: `${flake.leftPct}%`,
                  top: `${flake.topPx}px`,
                  width: `${flake.size}px`,
                  height: `${flake.size}px`,
                  '--shed-x': `${flake.driftX}px`,
                  '--shed-y': `${flake.fallY}px`,
                  '--shed-opacity': flake.opacity,
                  animationDuration: `${flake.durationMs}ms`,
                  animationDelay: `${flake.delayMs}ms`,
                } as React.CSSProperties
              }
            />
          ))}
        </span>
      )}
    </>
  )
}
