'use client'

import { useSyncExternalStore } from 'react'
import {
  CHRISTMAS_THEME_ACTIVE,
  FESTIVE_CHANGE_EVENT,
  FESTIVE_STORAGE_KEY,
  readFestiveEnabled,
} from './config'

export interface ChristmasModeState {
  isMounted: boolean
  isActive: boolean
  prefersReducedMotion: boolean
  isDocumentVisible: boolean
}

const emptySubscribe = () => () => {}

function subscribeFestive(onStoreChange: () => void) {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === FESTIVE_STORAGE_KEY) {
      onStoreChange()
    }
  }
  window.addEventListener(FESTIVE_CHANGE_EVENT, onStoreChange)
  window.addEventListener('storage', handleStorage)
  return () => {
    window.removeEventListener(FESTIVE_CHANGE_EVENT, onStoreChange)
    window.removeEventListener('storage', handleStorage)
  }
}

function subscribeReducedMotion(onStoreChange: () => void) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  mq.addEventListener('change', onStoreChange)
  return () => mq.removeEventListener('change', onStoreChange)
}

function readReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function subscribeVisibility(onStoreChange: () => void) {
  document.addEventListener('visibilitychange', onStoreChange)
  return () => document.removeEventListener('visibilitychange', onStoreChange)
}

function readVisibility(): boolean {
  return !document.hidden
}

/**
 * Lightweight local subscription to the existing festival toggle via useSyncExternalStore.
 * Avoids introducing a global state manager, React Context, or cascading effect updates.
 */
export function useChristmasMode(): ChristmasModeState {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )
  const enabled = useSyncExternalStore(
    subscribeFestive,
    readFestiveEnabled,
    () => false
  )
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion,
    () => false
  )
  const isDocumentVisible = useSyncExternalStore(
    subscribeVisibility,
    readVisibility,
    () => true
  )

  return {
    isMounted,
    isActive: isMounted && CHRISTMAS_THEME_ACTIVE && enabled,
    prefersReducedMotion,
    isDocumentVisible,
  }
}
