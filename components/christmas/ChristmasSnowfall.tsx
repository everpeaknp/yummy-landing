'use client'

import React from 'react'
import dynamic from 'next/dynamic'
import { useChristmasMode } from './useChristmasMode'
import { isDiagLayerAllowed } from './config'

const ChristmasSnowfallCanvas = dynamic(() => import('./ChristmasSnowfallCanvas'), {
  ssr: false,
})

/**
 * Ambient realistic snowfall layer for Christmas festival mode.
 * - Lazy-loads tsParticles exclusively when Christmas mode is active.
 * - Respects prefers-reduced-motion (does not mount when reduced motion is preferred).
 * - Unmounts and destroys the particle container completely when disabled.
 */
export function ChristmasSnowfall() {
  const { isActive, prefersReducedMotion, isDocumentVisible } = useChristmasMode()

  if (!isActive || prefersReducedMotion || !isDiagLayerAllowed('snowfall')) {
    return null
  }

  return <ChristmasSnowfallCanvas isDocumentVisible={isDocumentVisible} />
}
