import type {
  Engine,
  IDelta,
  IParticleUpdater,
  IShapeDrawData,
  IShapeDrawer,
  ISourceOptions,
  Particle,
} from '@tsparticles/engine'
import { loadBasic } from '@tsparticles/basic'
import { loadWobbleUpdater } from '@tsparticles/updater-wobble'
import {
  reportChristmasFrameDuration,
  type QualityPreset,
} from './christmasQuality'

export type ViewportTier = 'mobile' | 'tablet' | 'desktop'

interface SnowGroupCounts {
  background: number
  midground: number
  foreground: number
}

interface SoftSnowShapeData {
  softness?: number
  shadowAlpha?: number
  isDark?: boolean
}

interface WindParticle extends Particle {
  __snowPhase?: number
  __snowWindScale?: number
  __snowBaseDrift?: number
}

/**
 * Offscreen procedural soft-circle sprite cache (zero raster assets, zero per-frame gradient GC).
 * Pure white circular snowflakes with subtle cool-toned drop shadow ONLY in light mode.
 */
const stampCache = new Map<string, HTMLCanvasElement>()

function getSoftSnowStamp(softness: number, shadowAlpha: number, isDark: boolean): HTMLCanvasElement {
  const key = `${softness.toFixed(2)}_${shadowAlpha.toFixed(2)}_${isDark ? 'd' : 'l'}`
  const cached = stampCache.get(key)
  if (cached) return cached

  const size = 48
  const half = size / 2
  const radius = half - 5
  const off = document.createElement('canvas')
  off.width = size
  off.height = size
  const ctx = off.getContext('2d')

  if (ctx) {
    if (isDark) {
      const coreStop = Math.max(0.28, Math.min(0.72, 1 - softness))
      const snowGrad = ctx.createRadialGradient(half, half, 0, half, half, radius)
      snowGrad.addColorStop(0, 'rgba(255, 255, 255, 1)')
      snowGrad.addColorStop(coreStop, 'rgba(255, 255, 255, 0.96)')
      snowGrad.addColorStop(Math.min(0.92, coreStop + 0.22), 'rgba(255, 255, 255, 0.52)')
      snowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)')
      ctx.fillStyle = snowGrad
      ctx.beginPath()
      ctx.arc(half, half, radius, 0, Math.PI * 2)
      ctx.fill()
    } else {
      if (shadowAlpha > 0) {
        const sx = half + 0.9
        const sy = half + 3.2
        const sr = radius * 1.08
        const shadowGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr)
        shadowGrad.addColorStop(0, `rgba(98, 142, 200, ${shadowAlpha})`)
        shadowGrad.addColorStop(0.5, `rgba(122, 162, 212, ${shadowAlpha * 0.52})`)
        shadowGrad.addColorStop(1, 'rgba(138, 176, 222, 0)')
        ctx.fillStyle = shadowGrad
        ctx.beginPath()
        ctx.arc(sx, sy, sr, 0, Math.PI * 2)
        ctx.fill()
      }

      const coreStop = Math.max(0.32, Math.min(0.66, 1 - softness))
      const snowGrad = ctx.createRadialGradient(half, half, 0, half, half, radius)
      snowGrad.addColorStop(0, 'rgba(255, 255, 255, 1)')
      snowGrad.addColorStop(coreStop, 'rgba(255, 255, 255, 0.96)')
      snowGrad.addColorStop(Math.min(0.92, coreStop + 0.22), 'rgba(255, 255, 255, 0.5)')
      snowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)')
      ctx.fillStyle = snowGrad
      ctx.beginPath()
      ctx.arc(half, half, radius, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  stampCache.set(key, off)
  return off
}

const softSnowDrawer: IShapeDrawer = {
  draw(data: IShapeDrawData) {
    const { context, particle, radius } = data
    const shapeData = (particle.shapeData ?? {}) as SoftSnowShapeData
    const softness = shapeData.softness ?? 0.42
    const shadowAlpha = shapeData.shadowAlpha ?? 0
    const isDark = shapeData.isDark ?? true
    const stamp = getSoftSnowStamp(softness, shadowAlpha, isDark)
    const drawRadius = radius * (24 / 19)
    context.drawImage(stamp, -drawRadius, -drawRadius, drawRadius * 2, drawRadius * 2)
  },
}

/**
 * Coherent winter wind updater running inside tsParticles' own animation loop.
 * Also reports frame delta once per frame to the adaptive quality manager.
 */
function createWinterWindUpdater(): IParticleUpdater {
  let elapsedSec = 0
  let lastFrameStamp = 0

  return {
    init(particle: Particle) {
      const p = particle as WindParticle
      p.__snowPhase = Math.random() * Math.PI * 2
      p.__snowBaseDrift = (Math.random() - 0.5) * 0.22
      const group = particle.group
      p.__snowWindScale =
        group === 'foreground' ? 1.15 : group === 'midground' ? 0.85 : 0.55
    },
    isEnabled(particle: Particle) {
      return !particle.destroyed && !particle.spawning
    },
    update(particle: Particle, delta: IDelta) {
      const now = performance.now()
      // Advance shared wind clock and sample frame time at most once per animation frame
      if (now - lastFrameStamp > 4) {
        const frameMs = lastFrameStamp > 0 ? now - lastFrameStamp : delta.value || 16.6
        lastFrameStamp = now
        elapsedSec += Math.min(0.05, frameMs / 1000)
        reportChristmasFrameDuration(frameMs)
      }

      const dt = Math.min(0.05, (delta.value || 16.6) / 1000)
      const p = particle as WindParticle
      const phase = p.__snowPhase ?? 0
      const windScale = p.__snowWindScale ?? 0.8
      const baseDrift = p.__snowBaseDrift ?? 0

      const globalBreeze =
        Math.sin(elapsedSec * 0.24) * 0.42 + Math.sin(elapsedSec * 0.11 + 1.4) * 0.24
      const localEddy = Math.sin(elapsedSec * 0.9 + phase) * 0.14
      const targetVx = (globalBreeze + localEddy) * windScale + baseDrift

      const ease = 1 - Math.exp(-dt * 1.4)
      particle.velocity.x += (targetVx - particle.velocity.x) * ease
    },
  }
}

/**
 * Module-level stable initializer for @tsparticles/react v4 ParticlesProvider.
 * Registers ONLY minimal basic + wobble + custom soft-snow & winterWind modules.
 */
export async function initChristmasSnowfallEngine(engine: Engine): Promise<void> {
  await loadBasic(engine)
  await loadWobbleUpdater(engine)
  await engine.pluginManager.register((e) => {
    e.pluginManager.addShape(['soft-snow'], () => Promise.resolve(softSnowDrawer))
    e.pluginManager.addParticleUpdater('winterWind', () =>
      Promise.resolve(createWinterWindUpdater())
    )
  })
}

export function detectViewportTier(width: number): ViewportTier {
  if (width < 768) return 'mobile'
  if (width < 1024) return 'tablet'
  return 'desktop'
}

export function getSnowGroupCounts(tier: ViewportTier, densityScale: number): SnowGroupCounts {
  const base: Record<ViewportTier, SnowGroupCounts> = {
    desktop: { background: 78, midground: 46, foreground: 16 }, // 140 total at high
    tablet: { background: 52, midground: 30, foreground: 10 }, // 92 total at high
    mobile: { background: 36, midground: 18, foreground: 7 }, // 61 total at high
  }
  const counts = base[tier]
  return {
    background: Math.max(20, Math.round(counts.background * densityScale)),
    midground: Math.max(12, Math.round(counts.midground * densityScale)),
    foreground: Math.max(5, Math.round(counts.foreground * densityScale)),
  }
}

export function buildSnowfallOptions(
  isDark: boolean,
  tier: ViewportTier,
  quality: QualityPreset
): ISourceOptions {
  const counts = getSnowGroupCounts(tier, quality.snowDensityScale)

  const densityRef: Record<ViewportTier, { width: number; height: number }> = {
    desktop: { width: 1440, height: 820 },
    tablet: { width: 768, height: 944 },
    mobile: { width: 390, height: 764 },
  }
  const { width: refW, height: refH } = densityRef[tier]

  const bgShadow = isDark ? 0 : 0.42
  const midShadow = isDark ? 0 : 0.5
  const fgShadow = isDark ? 0 : 0.46

  return {
    autoPlay: true,
    fullScreen: { enable: false },
    background: {
      color: { value: 'transparent' },
    },
    fpsLimit: quality.snowFpsLimit,
    // Capped at 1x CSS resolution: soft circular flakes look indistinguishable at 1x
    // while cutting full-viewport canvas fill-rate and compositor bandwidth by 4x on 2x displays.
    detectRetina: false,
    pauseOnBlur: true,
    pauseOnOutsideViewport: true,
    smooth: false,
    particles: {
      number: {
        value: 0,
      },
      paint: {
        fill: {
          enable: true,
          color: { value: '#ffffff' },
        },
      },
      shape: {
        type: 'soft-snow',
      },
      move: {
        enable: true,
        direction: 'bottom',
        straight: false,
        random: true,
        outModes: {
          default: 'out',
          top: 'out',
          bottom: 'out',
          left: 'out',
          right: 'out',
        },
      },
      groups: {
        background: {
          number: {
            value: counts.background,
            density: {
              enable: true,
              width: refW,
              height: refH,
            },
          },
          size: {
            value: { min: 1.8, max: 3.1 },
          },
          opacity: {
            value: isDark ? { min: 0.38, max: 0.6 } : { min: 0.68, max: 0.86 },
          },
          shape: {
            type: 'soft-snow',
            options: {
              'soft-snow': {
                softness: 0.34,
                shadowAlpha: bgShadow,
                isDark,
              },
            },
          },
          move: {
            enable: true,
            direction: 'bottom',
            speed: { min: 0.55, max: 1.05 },
            straight: false,
            random: true,
            outModes: { default: 'out' },
          },
          wobble: {
            enable: true,
            distance: 5,
            speed: { min: -2.2, max: 2.2 },
          },
          zIndex: { value: 1 },
        },
        midground: {
          number: {
            value: counts.midground,
            density: {
              enable: true,
              width: refW,
              height: refH,
            },
          },
          size: {
            value: { min: 3.1, max: 5.0 },
          },
          opacity: {
            value: isDark ? { min: 0.68, max: 0.88 } : { min: 0.85, max: 0.98 },
          },
          shape: {
            type: 'soft-snow',
            options: {
              'soft-snow': {
                softness: 0.4,
                shadowAlpha: midShadow,
                isDark,
              },
            },
          },
          move: {
            enable: true,
            direction: 'bottom',
            speed: { min: 1.15, max: 1.9 },
            straight: false,
            random: true,
            outModes: { default: 'out' },
          },
          wobble: {
            enable: true,
            distance: 9,
            speed: { min: -3.6, max: 3.6 },
          },
          zIndex: { value: 2 },
        },
        foreground: {
          number: {
            value: counts.foreground,
            density: {
              enable: true,
              width: refW,
              height: refH,
            },
          },
          size: {
            value: { min: 5.0, max: 7.8 },
          },
          opacity: {
            value: isDark ? { min: 0.74, max: 0.92 } : { min: 0.88, max: 0.99 },
          },
          shape: {
            type: 'soft-snow',
            options: {
              'soft-snow': {
                softness: 0.52,
                shadowAlpha: fgShadow,
                isDark,
              },
            },
          },
          move: {
            enable: true,
            direction: 'bottom',
            speed: { min: 1.8, max: 2.75 },
            straight: false,
            random: true,
            outModes: { default: 'out' },
          },
          wobble: {
            enable: true,
            distance: 13,
            speed: { min: -2.8, max: 2.8 },
          },
          zIndex: { value: 3 },
        },
      },
    },
  }
}
