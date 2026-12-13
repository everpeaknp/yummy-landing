'use client'

import { useEffect, useRef, type RefObject } from 'react'

export type BulbColorVariant = 'gold' | 'champagne' | 'ice'

export interface BulbDescriptor {
  index: number
  nodeIndex: number
  color: BulbColorVariant
  restX: number
  restY: number
  restAngleDeg: number
  /** Per-bulb deterministic twinkle cycle (seconds) */
  twinkleDurationSec: number
  /** Negative phase offset so bulbs never flash in sync (seconds) */
  twinkleDelaySec: number
  /** Sequential stagger for occasional soft illumination waves (seconds) */
  waveDelaySec: number
  /** Slightly varied resting brightness per bulb */
  baseBrightness: number
}

export interface GarlandLayout {
  width: number
  height: number
  swags: number
  segsPerSwag: number
  nodeCount: number
  anchorIndices: number[]
  bulbs: BulbDescriptor[]
  initialPath: string
  restX: Float32Array
  restY: Float32Array
  segLen: Float32Array
  pinned: Uint8Array
}

/**
 * Deterministic bulb color assignment:
 * Predominantly warm golden (~56%) & champagne (~29%), with occasional icy-blue (~15%)
 * accents spaced naturally so two icy-blue bulbs never sit adjacent.
 */
function pickBulbColor(index: number, total: number): BulbColorVariant {
  if (total <= 8) {
    // 1 icy-blue accent on mobile (middle-right), rest warm gold & champagne
    if (index === Math.floor(total * 0.62)) return 'ice'
    return index % 3 === 1 ? 'champagne' : 'gold'
  }
  // Desktop / tablet: spaced icy-blue accents (e.g. indices 3, 10, 15 out of 18)
  if (index % 6 === 3) return 'ice'
  return index % 3 === 1 ? 'champagne' : 'gold'
}

/**
 * Deterministic pseudo-random helper in [0, 1) so SSR/CSR & resizes stay stable.
 */
function hash01(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

/**
 * Computes responsive multi-swag catenary geometry and bulb descriptors for a given navbar width.
 * - Mobile (<768px): 7 bulbs (1 graceful swag)
 * - Tablet (768-1099px): 12 bulbs (2 swags)
 * - Laptop (1100-1359px): 15 bulbs (3 swags)
 * - Desktop (>=1360px): 18 bulbs (3 swags)
 */
export function computeGarlandLayout(rawWidth: number): GarlandLayout {
  const width = Math.max(320, Math.round(rawWidth))

  let swags = 3
  let bulbsPerSwag = 6
  let sag = 24
  let height = 64

  if (width < 768) {
    swags = 1
    bulbsPerSwag = 7
    sag = 18
    height = 54
  } else if (width < 1100) {
    swags = 2
    bulbsPerSwag = 6
    sag = 21
    height = 58
  } else if (width < 1360) {
    swags = 3
    bulbsPerSwag = 5
    sag = 22
    height = 60
  }

  const segsPerSwag = (bulbsPerSwag + 1) * 2
  const nodeCount = swags * segsPerSwag + 1
  const restX = new Float32Array(nodeCount)
  const restY = new Float32Array(nodeCount)
  const pinned = new Uint8Array(nodeCount)
  const anchorIndices: number[] = []

  const marginX = 0
  const usableWidth = width - marginX * 2
  const swagWidth = usableWidth / swags
  const anchorY = 1.5

  for (let s = 0; s < swags; s++) {
    const startNode = s * segsPerSwag
    const xStart = marginX + s * swagWidth
    for (let k = 0; k <= segsPerSwag; k++) {
      if (s > 0 && k === 0) continue
      const idx = startNode + k
      const u = k / segsPerSwag
      restX[idx] = xStart + u * swagWidth
      // Smooth natural catenary sag curve
      const parabola = 4 * u * (1 - u)
      const sine = Math.sin(Math.PI * u)
      restY[idx] = anchorY + sag * (0.86 * parabola + 0.14 * sine)
      if (k === 0 || k === segsPerSwag) {
        pinned[idx] = 1
      }
    }
    anchorIndices.push(startNode)
  }
  anchorIndices.push(nodeCount - 1)

  const segLen = new Float32Array(nodeCount - 1)
  for (let i = 0; i < nodeCount - 1; i++) {
    const dx = restX[i + 1] - restX[i]
    const dy = restY[i + 1] - restY[i]
    segLen[i] = Math.hypot(dx, dy)
  }

  const totalBulbs = swags * bulbsPerSwag
  const bulbs: BulbDescriptor[] = []
  let bulbIdx = 0

  for (let s = 0; s < swags; s++) {
    const startNode = s * segsPerSwag
    for (let b = 0; b < bulbsPerSwag; b++) {
      const nodeIndex = startNode + (b + 1) * 2
      const tx = restX[nodeIndex + 1] - restX[nodeIndex - 1]
      const ty = restY[nodeIndex + 1] - restY[nodeIndex - 1]
      const restAngleDeg = (Math.atan2(ty, tx) * 180) / Math.PI

      const r1 = hash01(bulbIdx * 7 + 1)
      const r2 = hash01(bulbIdx * 13 + 3)
      const r3 = hash01(bulbIdx * 19 + 5)

      bulbs.push({
        index: bulbIdx,
        nodeIndex,
        color: pickBulbColor(bulbIdx, totalBulbs),
        restX: restX[nodeIndex],
        restY: restY[nodeIndex],
        restAngleDeg,
        twinkleDurationSec: +(3.4 + r1 * 2.8).toFixed(2),
        twinkleDelaySec: +(-(r2 * 5.6)).toFixed(2),
        waveDelaySec: +(bulbIdx * 0.24).toFixed(2),
        baseBrightness: +(0.82 + r3 * 0.18).toFixed(2),
      })
      bulbIdx++
    }
  }

  const initialPath = buildSmoothWirePath(restX, restY, swags, segsPerSwag)

  return {
    width,
    height,
    swags,
    segsPerSwag,
    nodeCount,
    anchorIndices,
    bulbs,
    initialPath,
    restX,
    restY,
    segLen,
    pinned,
  }
}

/**
 * Builds a single smooth SVG path interpolating each swag through midpoint quadratic
 * Beziers so pinned anchors meet sharply at the navbar while every hanging curve is C1 smooth.
 */
export function buildSmoothWirePath(
  x: Float32Array,
  y: Float32Array,
  swags: number,
  segsPerSwag: number
): string {
  const parts: string[] = []
  for (let s = 0; s < swags; s++) {
    const start = s * segsPerSwag
    const end = start + segsPerSwag
    parts.push(`M${x[start].toFixed(1)},${y[start].toFixed(1)}`)
    for (let i = start + 1; i < end; i++) {
      const mx = (x[i] + x[i + 1]) * 0.5
      const my = (y[i] + y[i + 1]) * 0.5
      parts.push(`Q${x[i].toFixed(1)},${y[i].toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}`)
    }
    parts.push(`L${x[end].toFixed(1)},${y[end].toFixed(1)}`)
  }
  return parts.join(' ')
}

export interface UseRopePhysicsParams {
  layout: GarlandLayout
  enabled: boolean
  containerRef: RefObject<HTMLDivElement | null>
  wirePathRef: RefObject<SVGPathElement | null>
  wireSheenRef: RefObject<SVGPathElement | null>
  bulbGroupRefs: RefObject<Array<SVGGElement | null>>
}

// Tuned spring-rope physics constants for restrained, realistic miniature fairy lights
const DAMPING = 0.922
const RESTORE_K = 28
const CONSTRAINT_ITERS = 5
const CONSTRAINT_STIFFNESS = 0.85
const INTERACTION_RADIUS = 64
const MAX_DISPLACEMENT = 18
const SETTLE_MOTION_EPS = 0.016
const SETTLE_OFFSET_EPS = 0.08
const SETTLE_REQUIRED_FRAMES = 10

/**
 * Lightweight, zero-allocation Verlet + spring-constraint rope simulation hook.
 * - Uses a single requestAnimationFrame loop that runs ONLY during interaction
 *   and while the wire is settling, then stops completely when below threshold.
 * - Mutates SVG path & bulb transforms directly via refs (zero React re-renders).
 * - Never performs DOM layout reads inside the animation loop.
 */
export function useRopePhysics({
  layout,
  enabled,
  containerRef,
  wirePathRef,
  wireSheenRef,
  bulbGroupRefs,
}: UseRopePhysicsParams): void {
  const layoutRef = useRef(layout)
  layoutRef.current = layout

  useEffect(() => {
    const containerEl = containerRef.current
    if (!containerEl) return

    // Always synchronize static rest geometry on layout or enabled change
    const writeDom = (x: Float32Array, y: Float32Array, px: Float32Array) => {
      const current = layoutRef.current
      const d = buildSmoothWirePath(x, y, current.swags, current.segsPerSwag)
      wirePathRef.current?.setAttribute('d', d)
      wireSheenRef.current?.setAttribute('d', d)

      const groups = bulbGroupRefs.current
      if (!groups) return
      const bulbs = current.bulbs
      for (let i = 0; i < bulbs.length; i++) {
        const g = groups[i]
        if (!g) continue
        const ni = bulbs[i].nodeIndex
        const tx = x[ni + 1] - x[ni - 1]
        const ty = y[ni + 1] - y[ni - 1]
        const tangentDeg = (Math.atan2(ty, tx) * 180) / Math.PI
        // Subtle inertial pendulum lag from horizontal node velocity
        const vx = x[ni] - px[ni]
        const swayLag = Math.max(-10, Math.min(10, -vx * 2.6))
        const angle = tangentDeg + swayLag
        g.setAttribute(
          'transform',
          `translate(${x[ni].toFixed(1)},${y[ni].toFixed(1)}) rotate(${angle.toFixed(1)})`
        )
      }
    }

    // Write clean resting frame immediately
    writeDom(layout.restX, layout.restY, layout.restX)
    containerEl.dataset.physicsActive = 'false'

    if (!enabled) {
      return
    }

    const n = layout.nodeCount
    const x = new Float32Array(layout.restX)
    const y = new Float32Array(layout.restY)
    const px = new Float32Array(layout.restX)
    const py = new Float32Array(layout.restY)
    const rx = layout.restX
    const ry = layout.restY
    const segLen = layout.segLen
    const pinned = layout.pinned
    const maxY = layout.height - 15

    // Cached container origin (updated only outside RAF via mount/resize)
    let originTop = 80
    let originLeft = 0
    const refreshBounds = () => {
      const rect = containerEl.getBoundingClientRect()
      originTop = rect.top
      originLeft = rect.left
    }
    refreshBounds()

    let rafId: number | null = null
    let lastTime = 0
    let quietFrames = 0

    // Pending cursor impulse state (updated in passive pointermove, consumed in RAF)
    let ptrX = -9999
    let ptrY = -9999
    let ptrVx = 0
    let ptrVy = 0
    let lastPtrX = -9999
    let lastPtrY = -9999
    let ptrFresh = false

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }
      lastTime = 0
      quietFrames = 0
      containerEl.dataset.physicsActive = 'false'
    }

    const step = (now: number) => {
      rafId = null
      const dt = lastTime > 0 ? Math.min(0.025, Math.max(0.004, (now - lastTime) / 1000)) : 0.016
      lastTime = now
      const dt2 = dt * dt

      // 1. Apply localized cursor displacement impulse if pointer recently moved near wire
      if (ptrFresh) {
        ptrFresh = false
        const r2 = INTERACTION_RADIUS * INTERACTION_RADIUS
        for (let i = 0; i < n; i++) {
          if (pinned[i]) continue
          const dx = x[i] - ptrX
          const dy = y[i] - ptrY
          const dist2 = dx * dx + dy * dy
          if (dist2 < r2) {
            const dist = Math.sqrt(dist2) || 0.001
            const falloff = 1 - dist / INTERACTION_RADIUS
            const weight = falloff * falloff
            // Blend gentle directional brush velocity + subtle radial nudge
            let pushX = ptrVx * 0.22 * weight
            let pushY = ptrVy * 0.22 * weight
            if (dist < 32) {
              const radial = ((32 - dist) / 32) * 1.15
              pushX += (dx / dist) * radial
              pushY += (dy / dist) * radial * 0.75 + 0.35 * radial
            }
            x[i] += pushX
            y[i] += pushY
          }
        }
      }

      // 2. Verlet integration with damping & subtle restoring spring toward natural catenary
      for (let i = 0; i < n; i++) {
        if (pinned[i]) {
          x[i] = rx[i]
          y[i] = ry[i]
          px[i] = rx[i]
          py[i] = ry[i]
          continue
        }
        const vx = (x[i] - px[i]) * DAMPING
        const vy = (y[i] - py[i]) * DAMPING
        px[i] = x[i]
        py[i] = y[i]

        const ax = (rx[i] - x[i]) * RESTORE_K
        // Subtle gravity bias keeps lateral swings naturally dipping slightly downward
        const lateralDip = Math.abs(x[i] - rx[i]) * 0.14
        const ay = (ry[i] + lateralDip - y[i]) * RESTORE_K

        x[i] += vx + ax * dt2
        y[i] += vy + ay * dt2
      }

      // 3. Spring distance constraints propagate motion naturally to neighboring bulbs
      for (let iter = 0; iter < CONSTRAINT_ITERS; iter++) {
        for (let i = 0; i < n - 1; i++) {
          const p0 = pinned[i]
          const p1 = pinned[i + 1]
          if (p0 && p1) continue

          const dx = x[i + 1] - x[i]
          const dy = y[i + 1] - y[i]
          const dist = Math.hypot(dx, dy) || 0.0001
          const diff = ((dist - segLen[i]) / dist) * CONSTRAINT_STIFFNESS

          if (p0) {
            x[i + 1] -= dx * diff
            y[i + 1] -= dy * diff
          } else if (p1) {
            x[i] += dx * diff
            y[i] += dy * diff
          } else {
            const half = diff * 0.5
            x[i] += dx * half
            y[i] += dy * half
            x[i + 1] -= dx * half
            y[i + 1] -= dy * half
          }
        }
      }

      // 4. Soft-clamp displacement envelope and evaluate kinetic energy for auto-sleep
      let maxMotion = 0
      let maxOffset = 0
      for (let i = 0; i < n; i++) {
        if (pinned[i]) continue
        const ox = x[i] - rx[i]
        const oy = y[i] - ry[i]
        const offDist = Math.hypot(ox, oy)
        if (offDist > MAX_DISPLACEMENT) {
          const scale = MAX_DISPLACEMENT / offDist
          x[i] = rx[i] + ox * scale
          y[i] = ry[i] + oy * scale
        }
        if (y[i] < 1.5) y[i] = 1.5
        if (y[i] > maxY) y[i] = maxY

        const motion = Math.abs(x[i] - px[i]) + Math.abs(y[i] - py[i])
        const offset = Math.abs(x[i] - rx[i]) + Math.abs(y[i] - ry[i])
        if (motion > maxMotion) maxMotion = motion
        if (offset > maxOffset) maxOffset = offset
      }

      writeDom(x, y, px)

      if (maxMotion < SETTLE_MOTION_EPS && maxOffset < SETTLE_OFFSET_EPS) {
        quietFrames++
        if (quietFrames >= SETTLE_REQUIRED_FRAMES) {
          // Snap cleanly to resting catenary and completely stop the animation loop
          x.set(rx)
          y.set(ry)
          px.set(rx)
          py.set(ry)
          writeDom(x, y, px)
          stopLoop()
          return
        }
      } else {
        quietFrames = 0
      }

      rafId = window.requestAnimationFrame(step)
    }

    const wakeLoop = () => {
      if (rafId !== null) return
      quietFrames = 0
      lastTime = 0
      containerEl.dataset.physicsActive = 'true'
      rafId = window.requestAnimationFrame(step)
    }

    const handlePointerMove = (e: PointerEvent) => {
      // Ignore touch pointers cleanly
      if (e.pointerType === 'touch') return
      const localX = e.clientX - originLeft
      const localY = e.clientY - originTop

      // Quick vertical hit-band rejection: skip work when cursor is far below the lights
      if (localY < -INTERACTION_RADIUS || localY > layout.height + INTERACTION_RADIUS) {
        lastPtrX = -9999
        lastPtrY = -9999
        return
      }

      if (lastPtrX > -9000) {
        ptrVx = Math.max(-22, Math.min(22, localX - lastPtrX))
        ptrVy = Math.max(-22, Math.min(22, localY - lastPtrY))
      } else {
        ptrVx = 0
        ptrVy = 0
      }
      lastPtrX = localX
      lastPtrY = localY
      ptrX = localX
      ptrY = localY

      if (Math.abs(ptrVx) > 0.25 || Math.abs(ptrVy) > 0.25) {
        ptrFresh = true
        wakeLoop()
      }
    }

    const handlePointerLeave = () => {
      lastPtrX = -9999
      lastPtrY = -9999
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('pointerleave', handlePointerLeave, { passive: true })
    window.addEventListener('resize', refreshBounds, { passive: true })

    return () => {
      stopLoop()
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerleave', handlePointerLeave)
      window.removeEventListener('resize', refreshBounds)
    }
  }, [layout, enabled, containerRef, wirePathRef, wireSheenRef, bulbGroupRefs])
}
