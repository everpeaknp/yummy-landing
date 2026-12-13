'use client'

import React from 'react'
import { useTheme } from '@/hooks/useTheme'
import { useChristmasMode } from './useChristmasMode'
import { writeFestiveEnabled } from './config'
import { activateChristmasTheme, restorePreChristmasTheme } from './christmasTheme'
import { ChristmasSnowfall } from './ChristmasSnowfall'
import { ChristmasBellCursor } from './ChristmasBellCursor'
import { ChristmasFairyLights } from './ChristmasFairyLights'

/**
 * Christmas festival effects & toggle controller.
 * Reuses the existing bottom-right toggle button and localStorage key.
 * - Phase 1 & 2: navbar snow, CTA snow caps, and Login Santa hat mount opt-in.
 * - Phase 3 & 4: ambient snowfall and 3D jingle bell cursor mount lazily here when active.
 */
export function ChristmasEffects() {
  const { isMounted, isActive } = useChristmasMode()
  const { theme, setTheme } = useTheme()

  if (!isMounted) return null

  const handleToggle = () => {
    const nextActive = !isActive
    if (nextActive) {
      activateChristmasTheme(theme, setTheme)
    } else {
      restorePreChristmasTheme(setTheme)
    }
    writeFestiveEnabled(nextActive)
  }

  if (!isActive) {
    return (
      <button
        onClick={handleToggle}
        title="Turn on Christmas Festive Mode"
        className="fixed bottom-3 right-3 z-40 px-3 py-1 rounded-full bg-white/80 dark:bg-black/70 backdrop-blur shadow text-xs font-medium text-slate-500 hover:text-orange-600 border border-slate-200 dark:border-white/10 transition-all flex items-center gap-1.5 opacity-70 hover:opacity-100"
      >
        <span>Festive Mode</span>
      </button>
    )
  }

  return (
    <>
      <ChristmasFairyLights />
      <ChristmasSnowfall />
      <ChristmasBellCursor />
      <button
        onClick={handleToggle}
        title="Toggle Christmas Festive Mode"
        className="fixed bottom-3 right-3 z-40 px-3 py-1.5 rounded-full bg-white/90 dark:bg-zinc-900/90 text-slate-700 dark:text-sky-200 border border-sky-200/80 dark:border-sky-400/20 shadow-sm text-xs font-semibold backdrop-blur transition-all hover:scale-105 flex items-center gap-1.5 opacity-80 hover:opacity-100"
      >
        <span>Christmas Mode</span>
      </button>
    </>
  )
}
