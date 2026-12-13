'use client'

import React, { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useTheme } from '@/hooks/useTheme'
import { createJingleBellRig, createStudioGoldEnvironment } from './jingleBellModel'
import {
  applyClickImpulse,
  applyPointerImpulse,
  createBellPhysicsState,
  REST_ROTATION,
  stepBellPhysics,
} from './bellCursorPhysics'
import {
  getChristmasQualityPreset,
  reportChristmasFrameDuration,
  reportWebGLSoftwareRenderer,
  useChristmasQuality,
} from './christmasQuality'
import styles from './christmas-bell-cursor.module.css'

interface ChristmasBellCursorCanvasProps {
  isDocumentVisible: boolean
}

const CANVAS_SIZE = 64
const HOTSPOT_X = 21
const HOTSPOT_Y = 15

const NATIVE_CURSOR_SELECTOR =
  'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"], [data-native-cursor]'

const CLICKABLE_SELECTOR =
  'a, button, summary, [role="button"], input[type="button"], input[type="submit"], input[type="checkbox"], input[type="radio"], label[for]'

const SOFTWARE_GPU_REGEX = /swiftshader|llvmpipe|software|basic render driver|mesa offscreen/i

function isNativeCursorTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return target.closest(NATIVE_CURSOR_SELECTOR) !== null
}

function isClickableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return target.closest(CLICKABLE_SELECTOR) !== null
}

/**
 * Interactive 3D golden Christmas jingle bell cursor.
 * - Defers WebGL initialization off initial page load (idle or first pointer move) so it
 *   never blocks LCP / causes initial-load Long Tasks.
 * - Coalesces high-frequency pointermove events into at most 1 visual update per RAF.
 * - Caches target lookups & body.classList mutations to prevent redundant style recalculations.
 * - Renders strictly on demand; stops requestAnimationFrame completely when settled.
 * - Automatically captures a crisp 1-shot 3D bell sprite and disposes WebGL when running on
 *   software rasterizers or low quality profiles for smooth 60 FPS pointer tracking.
 */
export default function ChristmasBellCursorCanvas({
  isDocumentVisible,
}: ChristmasBellCursorCanvasProps) {
  const { theme } = useTheme()
  const isDark = theme === 'dark'
  const quality = useChristmasQuality()

  const containerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const spriteRef = useRef<HTMLImageElement | null>(null)
  const isVisibleRef = useRef(isDocumentVisible)
  const qualityRef = useRef(quality)

  useEffect(() => {
    isVisibleRef.current = isDocumentVisible
  }, [isDocumentVisible])

  useEffect(() => {
    qualityRef.current = quality
  }, [quality])

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    const spriteImg = spriteRef.current
    if (!container || !canvas || !spriteImg) return

    let disposed = false
    let initialized = false
    let webglFailed = false
    let contextLost = false
    let spriteMode = false
    let touchSuppressed = false
    let nativeCursorOverridden = false
    let selectionActive = false
    let cursorVisible = false
    let isBodyClassActive = false

    let renderer: THREE.WebGLRenderer | null = null
    let scene: THREE.Scene | null = null
    let camera: THREE.PerspectiveCamera | null = null
    let studioEnv: { envMap: THREE.Texture; dispose: () => void } | null = null
    let bellRig: ReturnType<typeof createJingleBellRig> | null = null

    const physics = createBellPhysicsState()
    let targetScale = 1.0
    let rafId: number | null = null
    let lastFrameTime = 0
    let lastClientX: number | null = null
    let lastClientY: number | null = null
    let pendingX: number | null = null
    let pendingY: number | null = null
    let hasPendingPos = false

    // Target cache to avoid repeated DOM closest() queries on every mousemove
    let cachedTarget: EventTarget | null = null
    let cachedNeedsNative = false
    let cachedIsClickable = false

    let idleHandle: number | null = null

    const setBodyCursorHidden = (hidden: boolean) => {
      if (isBodyClassActive === hidden) return
      isBodyClassActive = hidden
      if (hidden) {
        document.body.classList.add('festive-cursor-active')
      } else {
        document.body.classList.remove('festive-cursor-active')
      }
    }

    const hideCustomCursor = () => {
      if (cursorVisible) {
        cursorVisible = false
        container.style.opacity = '0'
      }
      setBodyCursorHidden(false)
    }

    const showCustomCursor = () => {
      if (!initialized || webglFailed || contextLost || touchSuppressed || nativeCursorOverridden || selectionActive) {
        return
      }
      if (!cursorVisible) {
        cursorVisible = true
        container.style.opacity = '1'
      }
      setBodyCursorHidden(true)
    }

    const disposeWebGLResources = () => {
      if (bellRig) {
        bellRig.dispose()
        bellRig = null
      }
      if (studioEnv) {
        studioEnv.dispose()
        studioEnv = null
      }
      if (scene) {
        scene.clear()
        scene = null
      }
      if (renderer) {
        renderer.dispose()
        renderer = null
      }
      camera = null
    }

    const applyBellPose = () => {
      if (!bellRig) return
      bellRig.pivot.rotation.set(physics.rx, physics.ry, physics.rz)
      bellRig.pivot.scale.setScalar(physics.scale)
      bellRig.clapper.position.x = -THREE.MathUtils.clamp((physics.rz - REST_ROTATION.rz) * 0.22, -0.14, 0.14)
      bellRig.clapper.position.z = THREE.MathUtils.clamp((physics.rx - REST_ROTATION.rx) * 0.18, -0.12, 0.12)
    }

    const switchToLightweightSprite = (prebaked = false) => {
      if (spriteMode) return
      try {
        if (prebaked) {
          spriteImg.src = '/christmas/jingle-bell-sprite.webp'
        } else if (renderer && scene && camera && bellRig) {
          bellRig.pivot.rotation.set(REST_ROTATION.rx, REST_ROTATION.ry, REST_ROTATION.rz)
          bellRig.pivot.scale.setScalar(1)
          renderer.render(scene, camera)
          spriteImg.src = canvas.toDataURL('image/png')
        } else {
          spriteImg.src = '/christmas/jingle-bell-sprite.webp'
        }
        spriteImg.style.display = 'block'
        canvas.style.display = 'none'
        spriteMode = true
        disposeWebGLResources()
      } catch {
        // Stay on WebGL if snapshot fails
      }
    }

    const initBellRenderer = () => {
      if (initialized || webglFailed || disposed) return

      let r: THREE.WebGLRenderer
      try {
        r = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
          premultipliedAlpha: true,
          preserveDrawingBuffer: false,
        })
      } catch {
        webglFailed = true
        hideCustomCursor()
        return
      }

      const gl = r.getContext()
      if (!gl || gl.isContextLost()) {
        r.dispose()
        webglFailed = true
        hideCustomCursor()
        return
      }

      // Detect software rasterizer (SwiftShader / llvmpipe) BEFORE compiling PMREM/PBR shaders
      // so weak/software-rendered environments avoid multi-second shader compilation freezes
      let isSoftwareGpu = false
      try {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info')
        const gpuName = dbg
          ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
          : String(gl.getParameter(gl.RENDERER) || '')
        isSoftwareGpu = SOFTWARE_GPU_REGEX.test(gpuName)
      } catch {
        // Ignore debug extension errors
      }

      const preset = getChristmasQualityPreset()
      const forceLiveWebGL =
        (window as unknown as { __XMAS_FORCE_LIVE_WEBGL__?: boolean }).__XMAS_FORCE_LIVE_WEBGL__ ===
        true
      if (!forceLiveWebGL && (isSoftwareGpu || preset.useLightweightBellSprite)) {
        r.dispose()
        if (isSoftwareGpu) reportWebGLSoftwareRenderer()
        initialized = true
        switchToLightweightSprite(true)
        return
      }

      const dpr = Math.min(window.devicePixelRatio || 1, preset.bellMaxDpr)
      r.setPixelRatio(dpr)
      r.setSize(CANVAS_SIZE, CANVAS_SIZE, false)
      r.setClearColor(0x000000, 0)
      r.toneMapping = THREE.ACESFilmicToneMapping
      r.toneMappingExposure = 1.12
      r.outputColorSpace = THREE.SRGBColorSpace

      const sc = new THREE.Scene()
      const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 20)
      cam.position.set(0, -0.55, 9.6)
      cam.lookAt(0, -0.55, 0)

      const env = createStudioGoldEnvironment(r)
      sc.environment = env.envMap

      sc.add(new THREE.HemisphereLight('#fff9ee', '#8c6020', 1.05))
      const keyLight = new THREE.DirectionalLight('#fff6e4', 2.4)
      keyLight.position.set(-3.2, 4.5, 5.2)
      sc.add(keyLight)
      const rimLight = new THREE.DirectionalLight('#ffe4a8', 1.8)
      rimLight.position.set(3.8, 2.2, -3.5)
      sc.add(rimLight)

      const rig = createJingleBellRig()
      rig.pivot.position.set(-0.92, 1.18, 0)
      sc.add(rig.pivot)

      renderer = r
      scene = sc
      camera = cam
      studioEnv = env
      bellRig = rig
      initialized = true

      applyBellPose()
      r.render(sc, cam)
    }

    const renderCurrentPose = () => {
      if (!initialized || contextLost || !isVisibleRef.current) return

      if (spriteMode) {
        const deltaZ = physics.rz - REST_ROTATION.rz
        spriteImg.style.transform = `rotate(${(-deltaZ).toFixed(4)}rad) scale(${physics.scale.toFixed(4)})`
        return
      }

      if (qualityRef.current.useLightweightBellSprite) {
        switchToLightweightSprite()
        return
      }

      if (renderer && scene && camera) {
        applyBellPose()
        renderer.render(scene, camera)
      }
    }

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }
    }

    const tick = (now: number) => {
      rafId = null
      if (disposed || contextLost || !isVisibleRef.current) return

      const frameMs = lastFrameTime > 0 ? now - lastFrameTime : 16.6
      lastFrameTime = now
      reportChristmasFrameDuration(frameMs)

      // Apply coalesced pointer position update once per animation frame
      if (hasPendingPos && pendingX !== null && pendingY !== null) {
        container.style.transform = `translate3d(${pendingX - HOTSPOT_X}px, ${pendingY - HOTSPOT_Y}px, 0)`
        hasPendingPos = false
      }

      const stillMoving = stepBellPhysics(physics, frameMs / 1000, targetScale)
      renderCurrentPose()

      if (stillMoving || hasPendingPos) {
        rafId = window.requestAnimationFrame(tick)
      }
    }

    const wakeLoop = () => {
      if (disposed || contextLost || !isVisibleRef.current) return
      if (rafId === null) {
        lastFrameTime = performance.now()
        rafId = window.requestAnimationFrame(tick)
      }
    }

    // Defer WebGL initialization off initial page load so LCP & hydration stay unblocked
    const scheduleIdleInit = () => {
      if (typeof window.requestIdleCallback === 'function') {
        idleHandle = window.requestIdleCallback(
          () => {
            idleHandle = null
            initBellRenderer()
          },
          { timeout: 1800 }
        )
      } else {
        idleHandle = window.setTimeout(() => {
          idleHandle = null
          initBellRenderer()
        }, 600)
      }
    }
    scheduleIdleInit()

    const handlePointerMove = (e: PointerEvent) => {
      if (contextLost || webglFailed) return

      if (e.pointerType === 'touch') {
        touchSuppressed = true
        hideCustomCursor()
        return
      }
      touchSuppressed = false

      if (!initialized) {
        initBellRenderer()
        if (!initialized) return
      }

      // Cache DOM selector checks by target reference so rapid movement over the same element
      // performs zero closest() traversals
      if (e.target !== cachedTarget) {
        cachedTarget = e.target
        cachedNeedsNative = isNativeCursorTarget(e.target)
        cachedIsClickable = !cachedNeedsNative && isClickableTarget(e.target)
      }

      pendingX = e.clientX
      pendingY = e.clientY
      hasPendingPos = true

      if (cachedNeedsNative || selectionActive) {
        nativeCursorOverridden = true
        hideCustomCursor()
        lastClientX = e.clientX
        lastClientY = e.clientY
        return
      }

      nativeCursorOverridden = false
      showCustomCursor()

      const nextTargetScale = cachedIsClickable ? 1.07 : 1.0
      if (nextTargetScale !== targetScale) {
        targetScale = nextTargetScale
      }

      if (lastClientX !== null && lastClientY !== null) {
        const dx = e.clientX - lastClientX
        const dy = e.clientY - lastClientY
        if (dx !== 0 || dy !== 0) {
          applyPointerImpulse(physics, dx, dy)
        }
      }

      lastClientX = e.clientX
      lastClientY = e.clientY
      wakeLoop()
    }

    const handlePointerDown = (e: PointerEvent) => {
      if (contextLost || webglFailed) return
      if (e.pointerType === 'touch') {
        touchSuppressed = true
        hideCustomCursor()
        return
      }
      if (!initialized || nativeCursorOverridden || selectionActive) return
      applyClickImpulse(physics)
      wakeLoop()
    }

    const handleSelectionChange = () => {
      const sel = window.getSelection()
      const hasRange = Boolean(sel && sel.type === 'Range' && sel.toString().length > 0)
      selectionActive = hasRange
      if (hasRange) {
        hideCustomCursor()
      }
    }

    const handleMouseLeave = () => {
      if (cursorVisible) {
        cursorVisible = false
        container.style.opacity = '0'
      }
      lastClientX = null
      lastClientY = null
      cachedTarget = null
    }

    const handleBlur = () => {
      hideCustomCursor()
      stopLoop()
      lastClientX = null
      lastClientY = null
      cachedTarget = null
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop()
      } else if (cursorVisible && initialized) {
        renderCurrentPose()
      }
    }

    const handleContextLost = (e: Event) => {
      e.preventDefault()
      contextLost = true
      stopLoop()
      hideCustomCursor()
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('pointerdown', handlePointerDown, { passive: true })
    document.addEventListener('mouseleave', handleMouseLeave)
    document.addEventListener('selectionchange', handleSelectionChange)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('blur', handleBlur)
    canvas.addEventListener('webglcontextlost', handleContextLost)

    return () => {
      disposed = true
      if (idleHandle !== null) {
        if (typeof window.cancelIdleCallback === 'function') {
          window.cancelIdleCallback(idleHandle)
        } else {
          window.clearTimeout(idleHandle)
        }
      }
      stopLoop()
      setBodyCursorHidden(false)
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('mouseleave', handleMouseLeave)
      document.removeEventListener('selectionchange', handleSelectionChange)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('blur', handleBlur)
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      disposeWebGLResources()
    }
  }, [])

  return (
    <div
      ref={containerRef}
      id="christmas-bell-cursor"
      aria-hidden="true"
      className={styles.cursorContainer}
      style={{ transform: 'translate3d(-160px, -160px, 0)' }}
    >
      <div
        className={`${styles.cursorShadow} ${
          isDark ? styles.cursorShadowDark : styles.cursorShadowLight
        }`}
      />
      <canvas ref={canvasRef} className={styles.cursorCanvas} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={spriteRef}
        alt=""
        draggable={false}
        className={styles.cursorSprite}
        style={{ display: 'none' }}
      />
    </div>
  )
}
