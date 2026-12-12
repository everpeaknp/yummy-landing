'use client'

import { useSyncExternalStore } from 'react'

export type ChristmasQualityProfile = 'high' | 'balanced' | 'low'

export interface QualityPreset {
  profile: ChristmasQualityProfile
  /** Multiplier applied to viewport snow density */
  snowDensityScale: number
  /** Target FPS cap for snowfall */
  snowFpsLimit: number
  /** Cap WebGL cursor pixel ratio */
  bellMaxDpr: number
  /** Use pre-rendered 3D bell sprite fallback instead of continuous WebGL draws */
  useLightweightBellSprite: boolean
  /** Enable hover snow-shedding micro-interaction on CTA buttons */
  enableButtonSnowShed: boolean
}

export const QUALITY_PRESETS: Record<ChristmasQualityProfile, QualityPreset> = {
  high: {
    profile: 'high',
    snowDensityScale: 1.0,
    snowFpsLimit: 60,
    bellMaxDpr: 2,
    useLightweightBellSprite: false,
    enableButtonSnowShed: true,
  },
  balanced: {
    profile: 'balanced',
    snowDensityScale: 0.78,
    snowFpsLimit: 48,
    bellMaxDpr: 1.5,
    useLightweightBellSprite: false,
    enableButtonSnowShed: true,
  },
  low: {
    profile: 'low',
    snowDensityScale: 0.56,
    snowFpsLimit: 36,
    bellMaxDpr: 1,
    useLightweightBellSprite: true,
    enableButtonSnowShed: false,
  },
}

const listeners = new Set<() => void>()
let currentProfile: ChristmasQualityProfile | null = null
let lastSwitchAt = 0
let slowStreakMs = 0
let fastStreakMs = 0

function notifyListeners() {
  listeners.forEach((fn) => fn())
}

function detectInitialProfile(): ChristmasQualityProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'balanced'
  }

  const cores = navigator.hardwareConcurrency ?? 8
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  const saveData =
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true

  if (saveData || cores <= 2 || mem <= 2) {
    return 'low'
  }
  if (cores <= 4 || mem <= 4) {
    return 'balanced'
  }
  return 'high'
}

export function getChristmasQualityProfile(): ChristmasQualityProfile {
  if (currentProfile === null) {
    currentProfile = detectInitialProfile()
  }
  return currentProfile
}

export function getChristmasQualityPreset(): QualityPreset {
  return QUALITY_PRESETS[getChristmasQualityProfile()]
}

/**
 * Allows WebGL initialization to inform the quality manager if the active GPU
 * is a software rasterizer (e.g. SwiftShader/llvmpipe) without sniffing user-agent strings.
 */
export function reportWebGLSoftwareRenderer(): void {
  const prev = getChristmasQualityProfile()
  if (prev === 'high') {
    currentProfile = 'balanced'
    lastSwitchAt = performance.now()
    notifyListeners()
  }
}

/**
 * Feeds real measured frame duration (ms) from active animation loops into the
 * adaptive quality state machine with hysteresis and cooldowns to avoid thrashing.
 */
export function reportChristmasFrameDuration(frameMs: number): void {
  if (frameMs <= 0 || frameMs > 250) return // ignore tab-switch / background resume spikes

  const now = performance.now()
  const profile = getChristmasQualityProfile()

  // Downgrade path: sustained frame duration > 28ms (< ~35 FPS) for 2.2s, 8s cooldown
  if (frameMs > 28) {
    slowStreakMs += frameMs
    fastStreakMs = 0
    if (slowStreakMs >= 2200 && now - lastSwitchAt >= 8000) {
      const next: ChristmasQualityProfile =
        profile === 'high' ? 'balanced' : profile === 'balanced' ? 'low' : 'low'
      if (next !== profile) {
        currentProfile = next
        lastSwitchAt = now
        slowStreakMs = 0
        notifyListeners()
      }
    }
    return
  }

  // Upgrade path: sustained smooth frames < 18.5ms (>= ~54 FPS) for 7s, 14s cooldown
  if (frameMs < 18.5) {
    fastStreakMs += frameMs
    slowStreakMs = Math.max(0, slowStreakMs - frameMs * 0.5)
    if (fastStreakMs >= 7000 && now - lastSwitchAt >= 14000 && profile === 'balanced') {
      currentProfile = 'high'
      lastSwitchAt = now
      fastStreakMs = 0
      notifyListeners()
    }
    return
  }

  // Neutral band (18.5ms..28ms): gently decay both streaks
  slowStreakMs = Math.max(0, slowStreakMs - frameMs * 0.25)
  fastStreakMs = 0
}

function subscribeQuality(onStoreChange: () => void) {
  listeners.add(onStoreChange)
  return () => {
    listeners.delete(onStoreChange)
  }
}

export function useChristmasQuality(): QualityPreset {
  const profile = useSyncExternalStore(
    subscribeQuality,
    getChristmasQualityProfile,
    () => 'balanced' as ChristmasQualityProfile
  )
  return QUALITY_PRESETS[profile]
}
