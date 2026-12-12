'use client'

import React from 'react'
import dynamic from 'next/dynamic'
import { useChristmasMode } from './useChristmasMode'
import { isDiagLayerAllowed } from './config'

const NavbarSnowStrip = dynamic(() => import('./NavbarSnowStrip'), { ssr: false })

interface NavbarSnowOverlayProps {
  isDark: boolean
}

/**
 * Conditional integration hook for Navbar.tsx.
 * Renders nothing and loads zero assets when Christmas mode is inactive.
 */
export function NavbarSnowOverlay({ isDark }: NavbarSnowOverlayProps) {
  const { isActive } = useChristmasMode()
  if (!isActive || !isDiagLayerAllowed('static')) return null
  return <NavbarSnowStrip isDark={isDark} />
}
