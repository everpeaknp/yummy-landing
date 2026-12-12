'use client'

import React from 'react'
import dynamic from 'next/dynamic'
import { useChristmasMode } from './useChristmasMode'
import { isDiagLayerAllowed } from './config'
import styles from './christmas-snow.module.css'

const SnowCapDecoration = dynamic(() => import('./SnowCapDecoration'), { ssr: false })

export interface SnowCappedButtonProps {
  children: React.ReactNode
  /** Selects among 3 asymmetric snow cap textures */
  variant?: 1 | 2 | 3
  /** Set true for full-width buttons (e.g., pricing CTAs) */
  fullWidth?: boolean
  /** Visual height of the snow cap in px */
  capHeight?: number
  /** Horizontal bleed beyond button edges in px (negative hugs larger border radii) */
  bleedX?: number
  /** Fraction of cap height sitting above the button's top edge */
  liftRatio?: number
  /** Syncs subtle 1.02 hover scale on buttons that scale on hover */
  syncHoverScale?: boolean
}

/**
 * Reusable, opt-in Christmas snow decoration wrapper for selected primary CTA buttons.
 * - Returns children directly with zero wrapper DOM and zero asset requests when inactive.
 * - Always renders children synchronously; lazy-loads snow cap & shedding overlay only when active.
 */
export function SnowCappedButton({
  children,
  variant = 1,
  fullWidth = false,
  capHeight = 23,
  bleedX = 0,
  liftRatio = 0.6,
  syncHoverScale = false,
}: SnowCappedButtonProps) {
  const { isActive, prefersReducedMotion, isDocumentVisible } = useChristmasMode()

  if (!isActive || !isDiagLayerAllowed('static')) {
    return <>{children}</>
  }

  return (
    <div className={fullWidth ? styles.ctaWrapperFull : styles.ctaWrapperInline}>
      {children}
      <SnowCapDecoration
        variant={variant}
        capHeight={capHeight}
        bleedX={bleedX}
        liftRatio={liftRatio}
        syncHoverScale={syncHoverScale}
        prefersReducedMotion={prefersReducedMotion}
        isDocumentVisible={isDocumentVisible}
      />
    </div>
  )
}
