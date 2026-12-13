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
import {
  getSnowflakeSprite,
  preloadSnowflakeSprites,
  SNOWFLAKE_COLORS,
  SNOWFLAKE_VARIANT_COUNT,
} from './snowflakeSprites'

export type ViewportTier = 'mobile' | 'tablet' | 'desktop'

interface SnowGroupCounts {
  background: number
  midground: number
  foreground: number
}

interface SnowflakeParticle extends Particle {
  __snowPhase?: number
  __snowWindScale?: number
  __snowBaseDrift?: number
  __snowAngle?: number
  __snowSpin?: number
  __snowVariant?: number
  __snowColorIdx?: number
  __snowDelay?: number
  __snowAge?: number
  __snowFade?: number
}

/**
 * Live theme flag read by the custom shape drawer on each frame so switching between
 * dark (icy-blue) and light (soft lavender) updates snowflake colors immediately
 * without restarting or recreating the tsParticles container.
 */
let activeSnowfallIsDark =
  typeof document !== 'undefined'
    ? document.documentElement.classList.contains('dark')
    : true

export function setSnowfallTheme(isDark: boolean): void {
  activeSnowfallIsDark = isDark
}

/**
 * Custom tsParticles shape drawer rendering pre-rasterized 6-pointed SVG snowflake
 * sprites with smooth per-particle rotation and staggered fade-in (zero per-frame
 * SVG construction, zero blur/filter overhead, zero allocations).
 */
const snowflakeSvgDrawer: IShapeDrawer = {
  draw(data: IShapeDrawData) {
    const { context, particle, radius, opacity } = data
    const p = particle as SnowflakeParticle
    const fade = p.__snowFade ?? 1
    const alpha = opacity * fade
    if (alpha <= 0.01) return

    const isDark = activeSnowfallIsDark
    const variant = p.__snowVariant ?? 0
    const colorIdx = p.__snowColorIdx ?? 0
    const sprite = getSnowflakeSprite(variant, colorIdx, isDark)
    if (!sprite) return

    const angle = p.__snowAngle ?? 0
    if (angle !== 0) {
      context.rotate(angle)
    }

    const diameter = radius * 2
    const prevAlpha = context.globalAlpha
    context.globalAlpha = alpha
    context.drawImage(sprite, -radius, -radius, diameter, diameter)
    context.globalAlpha = prevAlpha
  },
}

/**
 * Coherent winter wind + slow natural snowflake rotation updater running inside
 * tsParticles' own animation loop. Also reports frame delta once per frame to
 * the adaptive quality manager.
 */
function createWinterWindUpdater(): IParticleUpdater {
  let elapsedSec = 0
  let lastFrameStamp = 0
  let initializedBatch = 0

  return {
    init(particle: Particle) {
      const p = particle as SnowflakeParticle
      p.__snowPhase = Math.random() * Math.PI * 2
      p.__snowBaseDrift = (Math.random() - 0.5) * 0.28
      const group = particle.group
      p.__snowWindScale =
        group === 'foreground' ? 1.05 : group === 'midground' ? 0.78 : 0.5

      p.__snowAngle = Math.random() * Math.PI * 2
      const spinDir = Math.random() < 0.5 ? -1 : 1
      const baseSpin =
        group === 'foreground'
          ? 0.14 + Math.random() * 0.26
          : group === 'midground'
            ? 0.18 + Math.random() * 0.32
            : 0.22 + Math.random() * 0.36
      p.__snowSpin = spinDir * baseSpin

      p.__snowVariant = Math.floor(Math.random() * SNOWFLAKE_VARIANT_COUNT)
      p.__snowColorIdx = Math.floor(Math.random() * SNOWFLAKE_COLORS.length)

      // Stagger initial entry delays over 0–2.0s to prevent synchronized waves
      p.__snowAge = 0
      p.__snowDelay = initializedBatch < 160 ? Math.random() * 2.0 : 0
      p.__snowFade = p.__snowDelay > 0 ? 0 : 1
      initializedBatch++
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
      const p = particle as SnowflakeParticle
      const phase = p.__snowPhase ?? 0
      const windScale = p.__snowWindScale ?? 0.75
      const baseDrift = p.__snowBaseDrift ?? 0

      // Gentle horizontal breeze + per-particle eddy for organic, unsynchronized drifting
      const globalBreeze =
        Math.sin(elapsedSec * 0.22) * 0.36 + Math.sin(elapsedSec * 0.095 + 1.4) * 0.22
      const localEddy = Math.sin(elapsedSec * 0.85 + phase) * 0.16
      const targetVx = (globalBreeze + localEddy) * windScale + baseDrift

      const ease = 1 - Math.exp(-dt * 1.35)
      particle.velocity.x += (targetVx - particle.velocity.x) * ease

      // Slow natural tumbling rotation
      const spin = p.__snowSpin ?? 0.22
      p.__snowAngle = (p.__snowAngle ?? 0) + (spin + localEddy * 0.25) * dt

      // Smooth staggered fade-in after randomized delay
      if ((p.__snowFade ?? 1) < 1) {
        const age = (p.__snowAge ?? 0) + dt
        p.__snowAge = age
        const delay = p.__snowDelay ?? 0
        p.__snowFade = age <= delay ? 0 : Math.min(1, (age - delay) / 0.65)
      }
    },
  }
}

/**
 * Module-level stable initializer for @tsparticles/react v4 ParticlesProvider.
 * Pre-renders the lightweight 6-pointed SVG snowflake sprites once and registers
 * ONLY minimal basic + wobble + custom snowflake-svg & winterWind modules.
 */
export async function initChristmasSnowfallEngine(engine: Engine): Promise<void> {
  await Promise.all([loadBasic(engine), loadWobbleUpdater(engine), preloadSnowflakeSprites()])
  await engine.pluginManager.register((e) => {
    e.pluginManager.addShape(['snowflake-svg'], () => Promise.resolve(snowflakeSvgDrawer))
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
    desktop: { background: 48, midground: 30, foreground: 14 }, // 92 total at high
    tablet: { background: 32, midground: 20, foreground: 9 }, // 61 total at high
    mobile: { background: 18, midground: 12, foreground: 6 }, // 36 total at high (reduced for mobile)
  }
  const counts = base[tier]
  return {
    background: Math.max(12, Math.round(counts.background * densityScale)),
    midground: Math.max(8, Math.round(counts.midground * densityScale)),
    foreground: Math.max(4, Math.round(counts.foreground * densityScale)),
  }
}

export function buildSnowfallOptions(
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

  return {
    autoPlay: true,
    fullScreen: { enable: false },
    background: {
      color: { value: 'transparent' },
    },
    fpsLimit: quality.snowFpsLimit,
    // Crisp retina rendering for detailed SVG snowflakes on desktop/tablet;
    // lean 1x backing store on mobile and low-quality profiles to protect FPS.
    detectRetina: tier !== 'mobile' && quality.profile !== 'low',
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
          color: { value: [...SNOWFLAKE_COLORS] },
        },
      },
      shape: {
        type: 'snowflake-svg',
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
        // Distant delicate crystals: 5px – 8.5px diameter (radius 2.5 – 4.25), opacity 0.25 – 0.50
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
            value: { min: 2.5, max: 4.25 },
          },
          opacity: {
            value: { min: 0.25, max: 0.5 },
          },
          shape: {
            type: 'snowflake-svg',
          },
          move: {
            enable: true,
            direction: 'bottom',
            speed: { min: 0.42, max: 0.85 },
            straight: false,
            random: true,
            outModes: { default: 'out' },
          },
          wobble: {
            enable: true,
            distance: 5,
            speed: { min: -2.0, max: 2.0 },
          },
          zIndex: { value: 1, sizeRate: 0, opacityRate: 0, velocityRate: 0 },
        },
        // Midground crystals: 8.5px – 13px diameter (radius 4.25 – 6.5), opacity 0.48 – 0.72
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
            value: { min: 4.25, max: 6.5 },
          },
          opacity: {
            value: { min: 0.48, max: 0.72 },
          },
          shape: {
            type: 'snowflake-svg',
          },
          move: {
            enable: true,
            direction: 'bottom',
            speed: { min: 0.85, max: 1.48 },
            straight: false,
            random: true,
            outModes: { default: 'out' },
          },
          wobble: {
            enable: true,
            distance: 9,
            speed: { min: -3.2, max: 3.2 },
          },
          zIndex: { value: 2, sizeRate: 0, opacityRate: 0, velocityRate: 0 },
        },
        // Foreground crystals: 13px – 18px diameter (radius 6.5 – 9.0), opacity 0.68 – 0.85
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
            value: { min: 6.5, max: 9.0 },
          },
          opacity: {
            value: { min: 0.68, max: 0.85 },
          },
          shape: {
            type: 'snowflake-svg',
          },
          move: {
            enable: true,
            direction: 'bottom',
            speed: { min: 1.42, max: 2.15 },
            straight: false,
            random: true,
            outModes: { default: 'out' },
          },
          wobble: {
            enable: true,
            distance: 12,
            speed: { min: -2.6, max: 2.6 },
          },
          zIndex: { value: 3, sizeRate: 0, opacityRate: 0, velocityRate: 0 },
        },
      },
    },
  }
}
