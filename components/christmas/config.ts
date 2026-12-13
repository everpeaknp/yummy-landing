/**
 * Christmas temporary seasonal theme configuration.
 * Set CHRISTMAS_THEME_ACTIVE to false to immediately revert to Dashain.
 */
export const CHRISTMAS_THEME_ACTIVE = true

/** Reuses the existing festival toggle persistence key from FestiveEffects.tsx */
export const FESTIVE_STORAGE_KEY = 'dashain_festive_mode'

/** Lightweight browser event to sync toggle state without a global state manager */
export const FESTIVE_CHANGE_EVENT = 'yummy:festive-mode-change'

export type ChristmasDiagLayer = 'static' | 'snowfall' | 'bell'

export function isDiagLayerAllowed(layer: ChristmasDiagLayer): boolean {
  if (typeof window === 'undefined') return true
  const mode = (window as unknown as { __XMAS_DIAG_MODE__?: string }).__XMAS_DIAG_MODE__
  if (!mode || mode === 'all' || mode === 'all2d') return true
  if (mode === 'snowfall2d') return layer === 'snowfall'
  return mode === layer
}

export function isDiagUse2DSnowfall(): boolean {
  if (typeof window === 'undefined') return false
  const mode = (window as unknown as { __XMAS_DIAG_MODE__?: string }).__XMAS_DIAG_MODE__
  return mode === 'snowfall2d' || mode === 'all2d'
}

export function isDiagDashainOverride(): boolean {
  if (typeof window === 'undefined') return false
  return (window as unknown as { __XMAS_DIAG_MODE__?: string }).__XMAS_DIAG_MODE__ === 'dashain'
}

export function readFestiveEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const saved = window.localStorage.getItem(FESTIVE_STORAGE_KEY)
    return saved === null ? true : saved === 'true'
  } catch {
    return true
  }
}

export function writeFestiveEnabled(next: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(FESTIVE_STORAGE_KEY, String(next))
  } catch {
    // Ignore restricted storage errors
  }
  window.dispatchEvent(new CustomEvent(FESTIVE_CHANGE_EVENT, { detail: { enabled: next } }))
}
