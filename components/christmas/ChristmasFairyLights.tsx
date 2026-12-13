'use client'

import React from 'react'
import dynamic from 'next/dynamic'
import { useChristmasMode } from './useChristmasMode'
import { isDiagLayerAllowed } from './config'

const ChristmasFairyLightsVisual = dynamic(() => import('./ChristmasFairyLightsVisual'), {
  ssr: false,
})

/**
 * Opt-in physics-based Christmas fairy lights garland positioned beneath the navbar.
 * - Lazy-loaded exclusively when Christmas Mode is active.
 * - Completely unmounted when Christmas Mode is disabled (zero DOM/listeners/RAF).
 * - Renders a static illuminated garland when prefers-reduced-motion is enabled.
 */
export function ChristmasFairyLights() {
  const { isActive, prefersReducedMotion, isDocumentVisible } = useChristmasMode()

  if (!isActive || !isDiagLayerAllowed('static')) {
    return null
  }

  return (
    <ChristmasFairyLightsVisual
      isDocumentVisible={isDocumentVisible}
      prefersReducedMotion={prefersReducedMotion}
    />
  )
}
