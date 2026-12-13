/**
 * Lightweight, reusable six-pointed SVG snowflake sprite generator & cache.
 * - Uses 3 distinct crystalline 6-fold SVG designs (via reused <defs>/<use> arms).
 * - Dark mode palette: subtle icy sky-blue (#BAE6FD, #7DD3FC, #E0F2FE).
 * - Light mode palette: soft lavender/purple (#A78BFA, #8B5CF6, #C4B5FD).
 * - Pre-renders each (variant, color, theme) SVG once to an offscreen 64x64 canvas
 *   so theme switches update flake colors immediately on the next frame with zero
 *   particle restarts, zero filters, zero blurs, and zero per-frame allocations.
 */

export const SNOWFLAKE_COLORS = ['#BAE6FD', '#7DD3FC', '#E0F2FE'] as const
export const SNOWFLAKE_LIGHT_COLORS = ['#A78BFA', '#8B5CF6', '#C4B5FD'] as const
export type SnowflakeColor =
  | (typeof SNOWFLAKE_COLORS)[number]
  | (typeof SNOWFLAKE_LIGHT_COLORS)[number]

export const SNOWFLAKE_VARIANT_COUNT = 3
const SPRITE_SIZE = 64

type SpriteMap = Map<string, HTMLCanvasElement>

const spriteCache: SpriteMap = new Map()
let preloadPromise: Promise<void> | null = null

function buildArmGroup(variant: number): string {
  if (variant === 0) {
    // Classic stellar dendrite: crisp main shaft + two balanced 60-degree chevron branch pairs
    return [
      '<line x1="32" y1="32" x2="32" y2="4.5" stroke-width="3.0" />',
      '<path d="M25.0 21.5 L32 16.2 L39.0 21.5" stroke-width="2.4" fill="none" />',
      '<path d="M27.0 13.5 L32 9.8 L37.0 13.5" stroke-width="2.2" fill="none" />',
    ].join('')
  }
  if (variant === 1) {
    // Delicate fern crystal: slender shaft + three graduated dendritic branch tiers
    return [
      '<line x1="32" y1="32" x2="32" y2="4" stroke-width="2.7" />',
      '<path d="M26.8 23.4 L32 19.6 L37.2 23.4" stroke-width="2.2" fill="none" />',
      '<path d="M24.2 17.4 L32 12.4 L39.8 17.4" stroke-width="2.3" fill="none" />',
      '<path d="M27.8 11.0 L32 7.8 L36.2 11.0" stroke-width="2.0" fill="none" />',
    ].join('')
  }
  // Variant 2: Stellar plate & filigree crystal with mid-arm facet and forked crown tips
  return [
    '<line x1="32" y1="32" x2="32" y2="5" stroke-width="2.9" />',
    '<polygon points="32,16.2 34.8,19.8 32,23.2 29.2,19.8" stroke-width="1.9" />',
    '<path d="M26.2 13.8 L32 10.0 L37.8 13.8" stroke-width="2.3" fill="none" />',
    '<path d="M29.0 7.6 L32 4.8 L35.0 7.6" stroke-width="1.9" fill="none" />',
  ].join('')
}

function buildCoreMarkup(variant: number, color: string): string {
  if (variant === 0) {
    return [
      `<polygon points="32,25.2 37.9,28.6 37.9,35.4 32,38.8 26.1,35.4 26.1,28.6" fill="none" stroke="${color}" stroke-width="2.1" stroke-linejoin="round" />`,
      `<circle cx="32" cy="32" r="2.5" fill="${color}" />`,
    ].join('')
  }
  if (variant === 1) {
    return `<polygon points="32,26.8 36.5,29.4 36.5,34.6 32,37.2 27.5,34.6 27.5,29.4" fill="${color}" fill-opacity="0.4" stroke="${color}" stroke-width="1.9" stroke-linejoin="round" />`
  }
  return [
    `<polygon points="32,24.2 38.8,28.1 38.8,35.9 32,39.8 25.2,35.9 25.2,28.1" fill="${color}" fill-opacity="0.28" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" />`,
    `<circle cx="32" cy="32" r="2.6" fill="${color}" />`,
  ].join('')
}

/**
 * Generates a lightweight, self-contained 6-pointed crystalline SVG string.
 * Reuses a single <g id="a"> arm rotated 6× by 60° via <use>.
 */
export function buildSnowflakeSvg(
  variant: number,
  color: SnowflakeColor,
  isDark: boolean
): string {
  const arm = buildArmGroup(variant)
  const core = buildCoreMarkup(variant, color)

  const rotatedUses = [0, 60, 120, 180, 240, 300]
    .map((deg) =>
      deg === 0
        ? '<use href="#a" />'
        : `<use href="#a" transform="rotate(${deg} 32 32)" />`
    )
    .join('')

  // On bright light-mode pages, a whisper-subtle soft violet rim behind the lavender arms
  // keeps pastel #C4B5FD flakes crisp without oversaturating the soft lavender palette.
  const lightContourLayer = isDark
    ? ''
    : `<g stroke="#7C3AED" stroke-opacity="0.2" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="translate(0 0.35) scale(1.02)" transform-origin="32 32">${rotatedUses}</g>`

  const innerSheen = isDark
    ? '<circle cx="32" cy="32" r="1.6" fill="#F0F9FF" fill-opacity="0.75" />'
    : '<circle cx="32" cy="32" r="1.4" fill="#F5F3FF" fill-opacity="0.82" />'

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SPRITE_SIZE}" height="${SPRITE_SIZE}" viewBox="0 0 64 64">`,
    `<defs><g id="a">${arm}</g></defs>`,
    lightContourLayer,
    `<g color="${color}" stroke="${color}" stroke-linecap="round" stroke-linejoin="round" fill="${color}" fill-opacity="0.26">${rotatedUses}</g>`,
    core,
    innerSheen,
    '</svg>',
  ].join('')
}

function cacheKey(variant: number, colorIdx: number, isDark: boolean): string {
  return `${variant}_${colorIdx}_${isDark ? 'd' : 'l'}`
}

function rasterizeSvgToCanvas(svg: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve) => {
    const off = document.createElement('canvas')
    off.width = SPRITE_SIZE
    off.height = SPRITE_SIZE

    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      const ctx = off.getContext('2d')
      if (ctx) {
        ctx.clearRect(0, 0, SPRITE_SIZE, SPRITE_SIZE)
        ctx.drawImage(img, 0, 0, SPRITE_SIZE, SPRITE_SIZE)
      }
      resolve(off)
    }
    img.onerror = () => resolve(off)
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })
}

/**
 * Pre-renders all 3 variants × 3 icy-blue colors × 2 themes (18 tiny 64×64 sprites)
 * once per page session. Subsequent calls return the resolved promise immediately.
 */
export function preloadSnowflakeSprites(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (preloadPromise) return preloadPromise

  const tasks: Promise<void>[] = []
  for (const isDark of [true, false]) {
    const palette = isDark ? SNOWFLAKE_COLORS : SNOWFLAKE_LIGHT_COLORS
    for (let v = 0; v < SNOWFLAKE_VARIANT_COUNT; v++) {
      for (let c = 0; c < palette.length; c++) {
        const key = cacheKey(v, c, isDark)
        if (spriteCache.has(key)) continue
        const svg = buildSnowflakeSvg(v, palette[c], isDark)
        tasks.push(
          rasterizeSvgToCanvas(svg).then((canvas) => {
            spriteCache.set(key, canvas)
          })
        )
      }
    }
  }

  preloadPromise = Promise.all(tasks).then(() => undefined)
  return preloadPromise
}

/**
 * Synchronous sprite lookup during render loop (zero allocation).
 * Returns undefined only during the brief initial decode before preload completes.
 */
export function getSnowflakeSprite(
  variant: number,
  colorIdx: number,
  isDark: boolean
): HTMLCanvasElement | undefined {
  const v = ((variant % SNOWFLAKE_VARIANT_COUNT) + SNOWFLAKE_VARIANT_COUNT) % SNOWFLAKE_VARIANT_COUNT
  const c = ((colorIdx % SNOWFLAKE_COLORS.length) + SNOWFLAKE_COLORS.length) % SNOWFLAKE_COLORS.length
  return spriteCache.get(cacheKey(v, c, isDark))
}
