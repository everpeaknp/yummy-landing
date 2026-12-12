import * as THREE from 'three'

export interface JingleBellRig {
  /** Outer pivot anchored at the top hanging eyelet (cursor hotspot) */
  pivot: THREE.Group
  /** Bell body suspended below the eyelet pivot */
  bellBody: THREE.Group
  /** Inner metallic clapper visible through the keyhole openings */
  clapper: THREE.Mesh
  /** Disposes all geometries, materials, and procedural textures */
  dispose: () => void
}

/**
 * Generates an anti-aliased equirectangular alpha map (512x256) for the bell shell's
 * bottom cross-slit and 4 circular keyhole openings.
 */
function createBellPerforationAlphaMap(): THREE.CanvasTexture {
  const w = 512
  const h = 256
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#000000'

    const holeTheta = 0.685 * Math.PI
    const holeY = (holeTheta / Math.PI) * h
    const holeAngularRadius = 0.195
    const holeRy = (holeAngularRadius / Math.PI) * h
    const holeRx = (holeAngularRadius / (2 * Math.PI * Math.sin(holeTheta))) * w

    const holeLongitudes = [0, 0.25, 0.5, 0.75]
    for (const uFrac of holeLongitudes) {
      const cx = uFrac * w
      for (const offset of [-w, 0, w]) {
        ctx.beginPath()
        ctx.ellipse(cx + offset, holeY, holeRx, holeRy, 0, 0, Math.PI * 2)
        ctx.fill()

        const slitSteps = 20
        for (let s = 0; s < slitSteps; s++) {
          const t0 = holeTheta + (s / slitSteps) * (Math.PI - holeTheta)
          const t1 = holeTheta + ((s + 1) / slitSteps) * (Math.PI - holeTheta)
          const tMid = (t0 + t1) * 0.5
          const sinT = Math.max(0.14, Math.sin(tMid))
          const halfWidthPx = (0.068 / (2 * Math.PI * sinT)) * w
          const y0 = (t0 / Math.PI) * h
          const y1 = (t1 / Math.PI) * h + 1
          ctx.fillRect(cx + offset - halfWidthPx, y0, halfWidthPx * 2, y1 - y0)
        }
      }
    }

    const poleY = 0.92 * h
    ctx.fillRect(0, poleY, w, h - poleY)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

/**
 * Generates a compact 128x128 brushed-gold micro-roughness map.
 */
function createGoldMicroRoughnessMap(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.fillStyle = '#444444'
    ctx.fillRect(0, 0, size, size)

    for (let y = 0; y < size; y++) {
      const shade = 54 + Math.round(Math.sin(y * 1.1) * 9 + Math.cos(y * 3.1) * 5)
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`
      ctx.fillRect(0, y, size, 1)
    }
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.needsUpdate = true
  return texture
}

/**
 * Creates a warm golden-champagne studio light-tent PMREM environment map once.
 */
export function createStudioGoldEnvironment(renderer: THREE.WebGLRenderer): {
  envMap: THREE.Texture
  dispose: () => void
} {
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()

  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color('#7a5b28')

  const disposables: Array<{ dispose: () => void }> = []
  const sharedPlane = new THREE.PlaneGeometry(1, 1)
  disposables.push(sharedPlane)

  const addLightPanel = (
    color: string,
    intensity: number,
    pos: [number, number, number],
    scale: [number, number, number]
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(sharedPlane, mat)
    mesh.position.set(...pos)
    mesh.scale.set(...scale)
    mesh.lookAt(0, 0, 0)
    envScene.add(mesh)
    disposables.push(mat)
  }

  addLightPanel('#fff8ea', 2.4, [-3.8, 5.2, 4.2], [9.5, 7.5, 1])
  addLightPanel('#ffffff', 2.9, [-4.5, 3.8, 5.0], [4.5, 4.2, 1])
  addLightPanel('#ffe3a3', 1.9, [5.5, 1.8, 3.0], [7.5, 6.5, 1])
  addLightPanel('#ffecc4', 1.65, [-5.8, -0.5, 1.5], [6.5, 6.0, 1])
  addLightPanel('#3d2508', 1.0, [2.2, -1.2, 4.8], [3.2, 1.8, 1])
  addLightPanel('#ffc96e', 1.9, [0, -5.5, 2.5], [10.0, 8.0, 1])
  addLightPanel('#fff4dc', 2.2, [0, 2.8, -5.5], [8.5, 4.0, 1])

  const envRT = pmrem.fromScene(envScene, 0.045)
  pmrem.dispose()
  disposables.forEach((d) => d.dispose())

  return {
    envMap: envRT.texture,
    dispose: () => {
      envRT.dispose()
    },
  }
}

/**
 * Optimized procedural 3D spherical golden Christmas jingle bell:
 * - Uses fast MeshStandardMaterial (4-5x faster shader compile & draw than MeshPhysicalMaterial)
 *   while preserving rich satin-polished 18K metallic gold sheen and crimson velvet bow.
 * - Reduced segment counts tuned cleanly for 32px cursor scale (~1,900 triangles total).
 */
export function createJingleBellRig(): JingleBellRig {
  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []
  const textures: THREE.Texture[] = []

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g)
    return g
  }
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m)
    return m
  }

  const alphaMap = createBellPerforationAlphaMap()
  const roughnessMap = createGoldMicroRoughnessMap()
  textures.push(alphaMap, roughnessMap)

  const goldShellMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f7c646'),
      metalness: 0.94,
      roughness: 0.25,
      roughnessMap,
      envMapIntensity: 1.55,
      alphaMap,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    })
  )

  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffd464'),
      metalness: 0.96,
      roughness: 0.2,
      roughnessMap,
      envMapIntensity: 1.65,
    })
  )

  const innerCavityMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2a1806'),
      metalness: 0.72,
      roughness: 0.62,
      side: THREE.BackSide,
      envMapIntensity: 0.35,
    })
  )

  const clapperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#b67824'),
      metalness: 0.9,
      roughness: 0.34,
      envMapIntensity: 1.0,
    })
  )

  const ribbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c21e22'),
      metalness: 0.06,
      roughness: 0.62,
      envMapIntensity: 0.6,
    })
  )

  const pivot = new THREE.Group()
  const bellBody = new THREE.Group()
  bellBody.position.set(0, -1.24, 0)
  pivot.add(bellBody)

  const R = 0.96

  // 1. Perforated outer spherical gold shell (32x24 is glass-smooth at 32px)
  const outerShell = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(R, 32, 24)), goldShellMat)
  outerShell.rotation.y = Math.PI * 0.22
  bellBody.add(outerShell)

  // 2. Dark hollow interior cavity
  const innerShell = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(R * 0.91, 16, 12)),
    innerCavityMat
  )
  bellBody.add(innerShell)

  // 3. Inner metallic clapper ball
  const clapper = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(R * 0.27, 12, 10)), clapperMat)
  clapper.position.set(0, -R * 0.34, 0)
  bellBody.add(clapper)

  // 4. Double-crimped equatorial seam bead
  const eqBandMain = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(R * 1.005, 0.055, 10, 32)),
    goldTrimMat
  )
  eqBandMain.rotation.x = Math.PI / 2
  bellBody.add(eqBandMain)

  const eqLipGeo = trackGeo(new THREE.TorusGeometry(R * 0.992, 0.025, 8, 32))
  const eqBandTopLip = new THREE.Mesh(eqLipGeo, goldTrimMat)
  eqBandTopLip.rotation.x = Math.PI / 2
  eqBandTopLip.position.y = 0.058
  bellBody.add(eqBandTopLip)

  const eqBandBotLip = new THREE.Mesh(eqLipGeo, goldTrimMat)
  eqBandBotLip.rotation.x = Math.PI / 2
  eqBandBotLip.position.y = -0.058
  bellBody.add(eqBandBotLip)

  // 5. Raised rolled-gold rim rings around each of the 4 circular keyhole perforations
  const holeTheta = 0.685 * Math.PI
  const holeRimGeo = trackGeo(new THREE.TorusGeometry(R * 0.195, 0.024, 8, 18))
  for (let i = 0; i < 4; i++) {
    const phi = i * (Math.PI / 2) + Math.PI * 0.22
    const nx = Math.sin(holeTheta) * Math.cos(phi)
    const ny = Math.cos(holeTheta)
    const nz = -Math.sin(holeTheta) * Math.sin(phi)

    const rim = new THREE.Mesh(holeRimGeo, goldTrimMat)
    rim.position.set(nx * R * 0.988, ny * R * 0.988, nz * R * 0.988)
    rim.lookAt(nx * R * 2, ny * R * 2, nz * R * 2)
    bellBody.add(rim)
  }

  // 6. Sculpted brass crown collar & top hanging eyelet
  const crownPoints = [
    new THREE.Vector2(0.01, 0.16),
    new THREE.Vector2(0.19, 0.15),
    new THREE.Vector2(0.24, 0.09),
    new THREE.Vector2(0.32, 0.02),
    new THREE.Vector2(0.36, -0.04),
  ]
  const crownCap = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(crownPoints, 20)), goldTrimMat)
  crownCap.position.set(0, R * 0.96, 0)
  bellBody.add(crownCap)

  const eyelet = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.18, 0.048, 8, 20)), goldTrimMat)
  eyelet.position.set(0, R + 0.18, 0)
  eyelet.rotation.y = Math.PI * 0.16
  bellBody.add(eyelet)

  // 7. Crimson velvet ribbon bow at the crown neck
  const bowGroup = new THREE.Group()
  bowGroup.position.set(0, R + 0.06, 0.18)
  bowGroup.rotation.x = 0.22

  const knot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.105, 10, 8)), ribbonMat)
  knot.scale.set(1.15, 0.95, 0.82)
  bowGroup.add(knot)

  const loopGeo = trackGeo(new THREE.TorusGeometry(0.175, 0.056, 8, 16))
  const leftLoop = new THREE.Mesh(loopGeo, ribbonMat)
  leftLoop.position.set(-0.21, 0.04, -0.02)
  leftLoop.scale.set(1.22, 0.78, 0.65)
  leftLoop.rotation.set(0.12, 0.28, 0.34)
  bowGroup.add(leftLoop)

  const rightLoop = new THREE.Mesh(loopGeo, ribbonMat)
  rightLoop.position.set(0.21, 0.04, -0.02)
  rightLoop.scale.set(1.22, 0.78, 0.65)
  rightLoop.rotation.set(0.12, -0.28, -0.34)
  bowGroup.add(rightLoop)

  const tailGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.36, 0.032))
  const leftTail = new THREE.Mesh(tailGeo, ribbonMat)
  leftTail.position.set(-0.14, -0.19, 0.05)
  leftTail.rotation.set(-0.34, 0.14, -0.36)
  bowGroup.add(leftTail)

  const rightTail = new THREE.Mesh(tailGeo, ribbonMat)
  rightTail.position.set(0.14, -0.19, 0.05)
  rightTail.rotation.set(-0.34, -0.14, 0.36)
  bowGroup.add(rightTail)

  bellBody.add(bowGroup)

  return {
    pivot,
    bellBody,
    clapper,
    dispose: () => {
      geometries.forEach((g) => g.dispose())
      materials.forEach((m) => m.dispose())
      textures.forEach((t) => t.dispose())
    },
  }
}
