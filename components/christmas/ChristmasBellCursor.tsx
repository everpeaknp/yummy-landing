'use client'

import React, { useSyncExternalStore } from 'react'
import dynamic from 'next/dynamic'
import { useChristmasMode } from './useChristmasMode'
import { isDiagLayerAllowed } from './config'

const ChristmasBellCursorCanvas = dynamic(() => import('./ChristmasBellCursorCanvas'), {
  ssr: false,
})

function subscribePointerCapability(onStoreChange: () => void) {
  const coarseMq = window.matchMedia('(pointer: coarse)')
  const fineMq = window.matchMedia('(any-pointer: fine)')
  coarseMq.addEventListener('change', onStoreChange)
  fineMq.addEventListener('change', onStoreChange)
  return () => {
    coarseMq.removeEventListener('change', onStoreChange)
    fineMq.removeEventListener('change', onStoreChange)
  }
}

/**
 * Returns true on non-touch desktop environments and hybrid devices with a fine mouse pointer.
 * Returns false on touch-only / coarse-pointer mobile and tablet devices.
 */
function readSupportsCustomCursor(): boolean {
  const isCoarsePrimary = window.matchMedia('(pointer: coarse)').matches
  const hasAnyFinePointer = window.matchMedia('(any-pointer: fine)').matches
  return !isCoarsePrimary || hasAnyFinePointer
}

/**
 * Interactive 3D golden Christmas jingle bell cursor.
 * - Lazy-loads Three.js exclusively when Christmas mode is active on desktop/fine-pointer devices.
 * - Automatically disabled on touch / coarse-pointer devices and under prefers-reduced-motion.
 * - Restores native cursor immediately when disabled or unmounted.
 */
export function ChristmasBellCursor() {
  const { isActive, prefersReducedMotion, isDocumentVisible } = useChristmasMode()
  const supportsCustomCursor = useSyncExternalStore(
    subscribePointerCapability,
    readSupportsCustomCursor,
    () => false
  )

  if (!isActive || prefersReducedMotion || !supportsCustomCursor || !isDiagLayerAllowed('bell')) {
    return null
  }

  return <ChristmasBellCursorCanvas isDocumentVisible={isDocumentVisible} />
}
