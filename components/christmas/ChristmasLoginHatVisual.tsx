'use client'

import React from 'react'
import { useTheme } from '@/hooks/useTheme'
import styles from './christmas-login-hat.module.css'

export interface ChristmasLoginHatVisualProps {
  variant: 'desktop' | 'mobile'
}

/**
 * Lazy-loaded static Santa hat overlay perched on the upper-right corner of the Login button.
 * Only fetched and rendered when Christmas mode is active.
 */
export default function ChristmasLoginHatVisual({ variant }: ChristmasLoginHatVisualProps) {
  const { theme } = useTheme()
  const isDark = theme === 'dark'

  return (
    <span
      aria-hidden="true"
      className={`${styles.hatAnchor} ${
        variant === 'mobile' ? styles.hatMobile : styles.hatDesktop
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/christmas/santa-hat.webp"
        alt=""
        draggable={false}
        decoding="async"
        className={`${styles.hatImage} ${isDark ? styles.hatDark : styles.hatLight}`}
      />
    </span>
  )
}
