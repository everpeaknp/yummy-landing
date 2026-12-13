'use client'

import React from 'react'
import dynamic from 'next/dynamic'
import { useChristmasMode } from './useChristmasMode'
import { isDiagLayerAllowed, isDiagUse2DSnowfall } from './config'

const ChristmasSnowfallCanvas = dynamic(() => import('./ChristmasSnowfallCanvas'), {
  ssr: false,
})

const ChristmasSnowfall2D = dynamic(() => import('./ChristmasSnowfall2D'), {
  ssr: false,
})

/**
 * Ambient realistic snowfall layer for Christmas festival mode.
 * - Lazy-loads snowfall rendering exclusively when Christmas mode is active.
 * - Respects prefers-reduced-motion (does not mount when reduced motion is preferred).
 * - Unmounts and destroys the particle container completely when disabled.
 */
export function ChristmasSnowfall() {
  const { isActive, prefersReducedMotion, isDocumentVisible } = useChristmasMode()

  if (!isActive || prefersReducedMotion || !isDiagLayerAllowed('snowfall')) {
    return null
  }

  if (isDiagUse2DSnowfall()) {
    return <ChristmasSnowfall2D isDocumentVisible={isDocumentVisible} />
  }

  return <ChristmasSnowfallCanvas isDocumentVisible={isDocumentVisible} />
}
