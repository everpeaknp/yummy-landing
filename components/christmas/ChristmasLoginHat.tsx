'use client'

import React from 'react'
import dynamic from 'next/dynamic'
import { useChristmasMode } from './useChristmasMode'
import { isDiagLayerAllowed } from './config'
import styles from './christmas-login-hat.module.css'

const ChristmasLoginHatVisual = dynamic(() => import('./ChristmasLoginHatVisual'), { ssr: false })

export interface ChristmasLoginHatProps {
  children: React.ReactNode
  /** 'desktop' for the navbar pill Login button, 'mobile' for the mobile drawer Login button */
  variant?: 'desktop' | 'mobile'
}

/**
 * Opt-in Christmas Santa hat wrapper exclusively for the existing Login button.
 * - Returns children directly with zero wrapper DOM and zero asset requests when inactive.
 * - Preserves original button dimensions, styling, and click functionality.
 */
export function ChristmasLoginHat({ children, variant = 'desktop' }: ChristmasLoginHatProps) {
  const { isActive } = useChristmasMode()

  if (!isActive || !isDiagLayerAllowed('static')) {
    return <>{children}</>
  }

  return (
    <div className={variant === 'mobile' ? styles.wrapperMobile : styles.wrapperDesktop}>
      {children}
      <ChristmasLoginHatVisual variant={variant} />
    </div>
  )
}
