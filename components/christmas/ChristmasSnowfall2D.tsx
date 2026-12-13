'use client'

import React, { useEffect, useRef } from 'react'
import { useTheme } from '@/hooks/useTheme'
import { reportChristmasFrameDuration, useChristmasQuality } from './christmasQuality'
import { detectViewportTier, getSnowGroupCounts } from './snowfallConfig'
import {
  getSnowflakeSprite,
  preloadSnowflakeSprites,
  SNOWFLAKE_COLORS,
  SNOWFLAKE_VARIANT_COUNT,
} from './snowflakeSprites'
import styles from './christmas-snowfall.module.css'

interface ChristmasSnowfall2DProps {
  isDocumentVisible: boolean
}

const OP_MIN_DARK = [0.25, 0.48, 0.68] as const
const OP_SPAN_DARK = [0.25, 0.24, 0.17] as const
const OP_MIN_LIGHT = [0.34, 0.54, 0.72] as const
const OP_SPAN_LIGHT = [0.22, 0.21, 0.13] as const
const WIND_SCALES = [0.5, 0.78, 1.05] as const

/**
 * Minimal zero-allocation Canvas 2D snowfall engine (flat TypedArray particle state).
 * Uses the exact same pre-rendered 6-pointed icy-blue SVG snowflake sprites, 5–18px
 * sizing, 0.25–0.85 opacity range, horizontal breeze drift, and slow natural rotation.
 */
export default function ChristmasSnowfall2D({ isDocumentVisible }: ChristmasSnowfall2DProps) {
  const { theme, mounted: themeMounted } = useTheme()
  const isDark = theme === 'dark'
  const quality = useChristmasQuality()

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const isVisibleRef = useRef(isDocumentVisible)
  const isDarkRef = useRef(isDark)
  const qualityRef = useRef(quality)

  useEffect(() => {
    isVisibleRef.current = isDocumentVisible
  }, [isDocumentVisible])

  useEffect(() => {
    isDarkRef.current = isDark
  }, [isDark])

  useEffect(() => {
    qualityRef.current = quality
  }, [quality])

  useEffect(() => {
    if (!themeMounted) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    void preloadSnowflakeSprites()

    let width = 0
    let height = 0
    let dpr = 1
    let currentTier = detectViewportTier(window.innerWidth)
    let activeCount = 0
    let rafId: number | null = null
    let lastDrawTime = 0
    let elapsedSec = 0

    // Pre-allocated typed arrays (max 120 particles -> ~6 KB total memory, 0 GC pressure)
    const MAX_P = 120
    const px = new Float32Array(MAX_P)
    const py = new Float32Array(MAX_P)
    const pr = new Float32Array(MAX_P)
    const pvy = new Float32Array(MAX_P)
    const pvx = new Float32Array(MAX_P)
    const pBaseDrift = new Float32Array(MAX_P)
    const pOpacity = new Float32Array(MAX_P)
    const pWobbleAmp = new Float32Array(MAX_P)
    const pWobbleFreq = new Float32Array(MAX_P)
    const pPhase = new Float32Array(MAX_P)
    const pAngle = new Float32Array(MAX_P)
    const pSpin = new Float32Array(MAX_P)
    const pDelay = new Float32Array(MAX_P)
    const pLayer = new Uint8Array(MAX_P) // 0=bg, 1=mid, 2=fg
    const pVariant = new Uint8Array(MAX_P)
    const pColorIdx = new Uint8Array(MAX_P)

    const rand = (min: number, max: number) => min + Math.random() * (max - min)

    const initParticles = () => {
      currentTier = detectViewportTier(window.innerWidth)
      const counts = getSnowGroupCounts(currentTier, 1)
      const total = Math.min(MAX_P, counts.background + counts.midground + counts.foreground)
      activeCount = total

      let idx = 0
      const fillGroup = (
        count: number,
        layer: 0 | 1 | 2,
        rMin: number,
        rMax: number,
        vyMin: number,
        vyMax: number,
        wAmp: number,
        wFreqMin: number,
        wFreqMax: number,
        spinMin: number,
        spinMax: number
      ) => {
        for (let i = 0; i < count && idx < MAX_P; i++, idx++) {
          pLayer[idx] = layer
          px[idx] = Math.random() * width
          py[idx] = Math.random() * height
          pr[idx] = rand(rMin, rMax)
          pvy[idx] = rand(vyMin, vyMax)
          pvx[idx] = 0
          pBaseDrift[idx] = rand(-11, 11)
          pWobbleAmp[idx] = wAmp * rand(0.75, 1.25)
          pWobbleFreq[idx] = rand(wFreqMin, wFreqMax)
          pPhase[idx] = Math.random() * Math.PI * 2
          pAngle[idx] = Math.random() * Math.PI * 2
          pSpin[idx] = (Math.random() < 0.5 ? -1 : 1) * rand(spinMin, spinMax)
          pDelay[idx] = rand(0, 2.0)
          pOpacity[idx] = Math.random()
          pVariant[idx] = Math.floor(Math.random() * SNOWFLAKE_VARIANT_COUNT)
          pColorIdx[idx] = Math.floor(Math.random() * SNOWFLAKE_COLORS.length)
        }
      }

      // Radii 2.5–9.0 => 5px–18px diameters across the 3 depth planes
      fillGroup(counts.background, 0, 2.5, 4.25, 22, 42, 7, 0.65, 1.4, 0.22, 0.55)
      fillGroup(counts.midground, 1, 4.25, 6.5, 44, 74, 12, 0.85, 1.75, 0.18, 0.48)
      fillGroup(counts.foreground, 2, 6.5, 9.0, 70, 106, 16, 0.75, 1.5, 0.14, 0.38)
    }

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect()
      width = Math.max(1, Math.round(rect?.width ?? window.innerWidth))
      height = Math.max(1, Math.round(rect?.height ?? Math.max(1, window.innerHeight - 80)))
      currentTier = detectViewportTier(window.innerWidth)
      dpr =
        currentTier !== 'mobile' && qualityRef.current.profile !== 'low'
          ? Math.min(2, window.devicePixelRatio || 1)
          : 1
      const targetW = Math.round(width * dpr)
      const targetH = Math.round(height * dpr)
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW
        canvas.height = targetH
      }
      if (activeCount === 0) {
        initParticles()
      }
    }

    resize()

    let resizeTimer: number | undefined
    const handleResize = () => {
      window.clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => {
        const prevW = width
        resize()
        if (Math.abs(width - prevW) > 120) {
          initParticles()
        }
      }, 240)
    }

    const render = (now: number) => {
      rafId = null
      if (!isVisibleRef.current) return

      const q = qualityRef.current
      const minInterval = 1000 / q.snowFpsLimit
      if (lastDrawTime > 0 && now - lastDrawTime < minInterval - 1.5) {
        rafId = window.requestAnimationFrame(render)
        return
      }

      const rawMs = lastDrawTime > 0 ? now - lastDrawTime : 16.6
      lastDrawTime = now
      reportChristmasFrameDuration(rawMs)

      const dt = Math.min(0.05, rawMs / 1000)
      elapsedSec += dt

      const dark = isDarkRef.current
      const opMin = dark ? OP_MIN_DARK : OP_MIN_LIGHT
      const opSpan = dark ? OP_SPAN_DARK : OP_SPAN_LIGHT

      const globalBreeze =
        Math.sin(elapsedSec * 0.22) * 22 + Math.sin(elapsedSec * 0.095 + 1.4) * 13
      const ease = 1 - Math.exp(-dt * 1.35)

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const counts = getSnowGroupCounts(currentTier, q.snowDensityScale)
      const targetCount = Math.min(
        activeCount,
        counts.background + counts.midground + counts.foreground
      )

      for (let i = 0; i < targetCount; i++) {
        const layer = pLayer[i]
        const localEddy = Math.sin(elapsedSec * 0.85 + pPhase[i]) * 8
        const targetVx = (globalBreeze + localEddy) * WIND_SCALES[layer] + pBaseDrift[i]
        pvx[i] += (targetVx - pvx[i]) * ease

        const wobbleVx =
          Math.cos(elapsedSec * pWobbleFreq[i] + pPhase[i]) * pWobbleAmp[i] * pWobbleFreq[i] * 0.34

        px[i] += (pvx[i] + wobbleVx) * dt
        py[i] += pvy[i] * dt
        pAngle[i] += (pSpin[i] + localEddy * 0.015) * dt

        const r = pr[i]
        const pad = r * 2.2
        if (py[i] > height + pad) {
          py[i] = -pad
          px[i] = Math.random() * width
        } else if (px[i] < -pad) {
          px[i] = width + pad
        } else if (px[i] > width + pad) {
          px[i] = -pad
        }

        const fade =
          elapsedSec <= pDelay[i] ? 0 : Math.min(1, (elapsedSec - pDelay[i]) / 0.65)
        if (fade <= 0.01) continue

        const sprite = getSnowflakeSprite(pVariant[i], pColorIdx[i], dark)
        if (!sprite) continue

        const cos = Math.cos(pAngle[i]) * dpr
        const sin = Math.sin(pAngle[i]) * dpr
        ctx.setTransform(cos, sin, -sin, cos, px[i] * dpr, py[i] * dpr)
        ctx.globalAlpha = (opMin[layer] + pOpacity[i] * opSpan[layer]) * fade
        ctx.drawImage(sprite, -r, -r, r * 2, r * 2)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.globalAlpha = 1

      rafId = window.requestAnimationFrame(render)
    }

    const start = () => {
      if (rafId === null && isVisibleRef.current) {
        lastDrawTime = 0
        rafId = window.requestAnimationFrame(render)
      }
    }

    const stop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }
    }

    const handleVisibility = () => {
      if (document.hidden) {
        stop()
      } else {
        start()
      }
    }

    window.addEventListener('resize', handleResize, { passive: true })
    document.addEventListener('visibilitychange', handleVisibility)
    start()

    return () => {
      stop()
      window.clearTimeout(resizeTimer)
      window.removeEventListener('resize', handleResize)
      document.removeEventListener('visibilitychange', handleVisibility)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [themeMounted])

  if (!themeMounted) return null

  return (
    <div aria-hidden="true" className={styles.snowfallLayer}>
      <canvas ref={canvasRef} id="christmas-snowfall" className={styles.snowfallCanvasHost} />
    </div>
  )
}
