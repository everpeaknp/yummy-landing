import { CHRISTMAS_THEME_ACTIVE, FESTIVE_STORAGE_KEY } from './config'

export type AppTheme = 'light' | 'dark'

/** Stores the user's non-festive theme preference so disabling Christmas Mode restores it */
export const CHRISTMAS_PREV_THEME_KEY = 'christmas_prev_theme'

/** Tracks an explicit user manual theme override while Christmas Mode is active */
export const CHRISTMAS_THEME_OVERRIDE_KEY = 'christmas_theme_override'

function isChristmasActiveInStorage(): boolean {
  if (!CHRISTMAS_THEME_ACTIVE || typeof window === 'undefined') return false
  try {
    const saved = window.localStorage.getItem(FESTIVE_STORAGE_KEY)
    return saved === null || saved === 'true'
  } catch {
    return false
  }
}

/**
 * Generates the synchronous pre-paint inline script for app/layout.tsx.
 * Prevents theme flicker (FOUC) and hydration mismatches:
 * - When Christmas Mode is initially active and no manual override exists, defaults to dark
 *   while capturing the user's prior non-festive theme in christmas_prev_theme.
 * - When the user has explicitly selected light/dark during Christmas, respects that choice
 *   across navigations and refreshes.
 * - When Christmas Mode is disabled (or CHRISTMAS_THEME_ACTIVE is false), falls back to the
 *   standard localStorage 'theme' behavior untouched.
 */
export function getChristmasThemeInitScript(): string {
  if (!CHRISTMAS_THEME_ACTIVE) {
    return `(function(){try{var t=localStorage.getItem('theme');if(t==='dark'){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`
  }

  return `(function(){try{var saved=localStorage.getItem('theme');var festive=localStorage.getItem('${FESTIVE_STORAGE_KEY}');var isChristmas=festive===null||festive==='true';if(isChristmas){var ov=localStorage.getItem('${CHRISTMAS_THEME_OVERRIDE_KEY}');if(ov==='light'||ov==='dark'){if(ov==='dark'){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}localStorage.setItem('theme',ov);}else{if(!localStorage.getItem('${CHRISTMAS_PREV_THEME_KEY}')){localStorage.setItem('${CHRISTMAS_PREV_THEME_KEY}',saved==='dark'?'dark':'light');}document.documentElement.classList.add('dark');localStorage.setItem('theme','dark');}}else{if(saved==='dark'){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}}catch(e){}})();`
}

/**
 * Called by ThemeContext.toggleTheme when the user manually switches light/dark.
 * Persists the explicit override while Christmas Mode is active so future renders,
 * navigations, and refreshes never force dark mode back over the user's choice.
 */
export function recordChristmasManualTheme(nextTheme: AppTheme): void {
  if (!isChristmasActiveInStorage()) return
  try {
    window.localStorage.setItem(CHRISTMAS_THEME_OVERRIDE_KEY, nextTheme)
  } catch {
    // Ignore storage quota/privacy errors
  }
}

/**
 * Called when the user activates Christmas Mode via the toggle button.
 * Snapshots the user's current non-festive theme and switches to dark mode.
 */
export function activateChristmasTheme(
  currentTheme: AppTheme,
  applyTheme: (next: AppTheme) => void
): void {
  try {
    window.localStorage.setItem(CHRISTMAS_PREV_THEME_KEY, currentTheme)
    window.localStorage.removeItem(CHRISTMAS_THEME_OVERRIDE_KEY)
  } catch {
    // Ignore storage errors
  }
  applyTheme('dark')
}

/**
 * Called when the user disables Christmas Mode via the toggle button.
 * Restores the user's previous non-festive theme preference and clears Christmas theme keys.
 */
export function restorePreChristmasTheme(applyTheme: (next: AppTheme) => void): void {
  let previousTheme: AppTheme = 'light'
  try {
    const savedPrev = window.localStorage.getItem(CHRISTMAS_PREV_THEME_KEY)
    if (savedPrev === 'dark' || savedPrev === 'light') {
      previousTheme = savedPrev
    }
    window.localStorage.removeItem(CHRISTMAS_PREV_THEME_KEY)
    window.localStorage.removeItem(CHRISTMAS_THEME_OVERRIDE_KEY)
  } catch {
    // Ignore storage errors
  }
  applyTheme(previousTheme)
}
