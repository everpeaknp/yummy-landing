'use client'

import React from 'react'
import styles from './christmas-snow.module.css'

interface NavbarSnowStripProps {
  isDark: boolean
}

/**
 * Lazy-loaded upper-edge navbar snow strip.
 * Only fetched and rendered when Christmas mode is active.
 */
export default function NavbarSnowStrip({ isDark }: NavbarSnowStripProps) {
  return (
    <div aria-hidden="true" className={styles.navbarSnowWrap}>
      <div
        className={`${styles.navbarSnowStrip} ${
          isDark ? styles.navbarSnowDark : styles.navbarSnowLight
        }`}
      />
    </div>
  )
}
