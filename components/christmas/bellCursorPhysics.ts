export interface BellPhysicsState {
  rx: number
  ry: number
  rz: number
  vx: number
  vy: number
  vz: number
  scale: number
  scaleVel: number
}

export const REST_ROTATION = {
  rx: 0.16,
  ry: -0.18,
  rz: 0.22,
} as const

const MAX_OFFSET = {
  rx: 0.48,
  ry: 0.55,
  rz: 0.62,
} as const

const SPRING_STIFFNESS = 145
const SPRING_DAMPING = 10.6
const YAW_STIFFNESS = 95
const YAW_DAMPING = 9.2
const SCALE_STIFFNESS = 260
const SCALE_DAMPING = 18

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v
}

export function createBellPhysicsState(): BellPhysicsState {
  return {
    rx: REST_ROTATION.rx,
    ry: REST_ROTATION.ry,
    rz: REST_ROTATION.rz,
    vx: 0,
    vy: 0,
    vz: 0,
    scale: 1,
    scaleVel: 0,
  }
}

/**
 * Transfers pointer movement delta (px) into angular momentum on the hanging bell.
 * Moving right swings the suspended bell left behind the top eyelet pivot.
 */
export function applyPointerImpulse(
  state: BellPhysicsState,
  dx: number,
  dy: number
): void {
  // Clamp per-event delta so tab-switch or sudden cursor jumps never explode velocity
  const cdx = clamp(dx, -90, 90)
  const cdy = clamp(dy, -90, 90)

  // Roll (Z) swings opposite horizontal travel; Pitch (X) tilts naturally with vertical travel
  state.vz = clamp(state.vz - cdx * 0.105, -14, 14)
  state.vx = clamp(state.vx + cdy * 0.065, -10, 10)
  // Subtle cross-axis twist gives authentic 3D pendulum inertia
  state.vy = clamp(state.vy + cdx * 0.048 - cdy * 0.025, -10, 10)
}

/**
 * Subtle rotational tap impulse when the user clicks.
 */
export function applyClickImpulse(state: BellPhysicsState): void {
  const dir = state.vz >= 0 ? -1 : 1
  state.vz = clamp(state.vz + dir * 4.4, -12, 12)
  state.vx = clamp(state.vx + 2.6, -10, 10)
  state.vy = clamp(state.vy + dir * 3.0, -10, 10)
  state.scaleVel -= 1.35
}

/**
 * Advances damped spring-pendulum physics by dt seconds (semi-implicit Euler).
 * Returns true if the bell is still moving and requires another frame render.
 */
export function stepBellPhysics(
  state: BellPhysicsState,
  dtRaw: number,
  targetScale: number
): boolean {
  const dt = Math.min(0.033, Math.max(0.001, dtRaw))

  // Sub-step twice for unconditional numerical stability on slow frames
  const subDt = dt * 0.5
  for (let i = 0; i < 2; i++) {
    const dx = state.rx - REST_ROTATION.rx
    const dy = state.ry - REST_ROTATION.ry
    const dz = state.rz - REST_ROTATION.rz

    const ax = -SPRING_STIFFNESS * dx - SPRING_DAMPING * state.vx
    const ay = -YAW_STIFFNESS * dy - YAW_DAMPING * state.vy
    const az = -SPRING_STIFFNESS * dz - SPRING_DAMPING * state.vz

    state.vx += ax * subDt
    state.vy += ay * subDt
    state.vz += az * subDt

    state.rx = clamp(
      state.rx + state.vx * subDt,
      REST_ROTATION.rx - MAX_OFFSET.rx,
      REST_ROTATION.rx + MAX_OFFSET.rx
    )
    state.ry = clamp(
      state.ry + state.vy * subDt,
      REST_ROTATION.ry - MAX_OFFSET.ry,
      REST_ROTATION.ry + MAX_OFFSET.ry
    )
    state.rz = clamp(
      state.rz + state.vz * subDt,
      REST_ROTATION.rz - MAX_OFFSET.rz,
      REST_ROTATION.rz + MAX_OFFSET.rz
    )

    const ds = state.scale - targetScale
    const aScale = -SCALE_STIFFNESS * ds - SCALE_DAMPING * state.scaleVel
    state.scaleVel += aScale * subDt
    state.scale = clamp(state.scale + state.scaleVel * subDt, 0.86, 1.18)
  }

  const posEps = 0.0008
  const velEps = 0.003
  const settled =
    Math.abs(state.rx - REST_ROTATION.rx) < posEps &&
    Math.abs(state.ry - REST_ROTATION.ry) < posEps &&
    Math.abs(state.rz - REST_ROTATION.rz) < posEps &&
    Math.abs(state.vx) < velEps &&
    Math.abs(state.vy) < velEps &&
    Math.abs(state.vz) < velEps &&
    Math.abs(state.scale - targetScale) < 0.001 &&
    Math.abs(state.scaleVel) < 0.004

  if (settled) {
    state.rx = REST_ROTATION.rx
    state.ry = REST_ROTATION.ry
    state.rz = REST_ROTATION.rz
    state.vx = 0
    state.vy = 0
    state.vz = 0
    state.scale = targetScale
    state.scaleVel = 0
    return false
  }

  return true
}
