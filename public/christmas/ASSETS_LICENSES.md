# Christmas Festival Theme — Asset Sources & Licenses

All Christmas assets are optimized and isolated locally under `public/christmas/`.

## Phase 1 — Snow Accumulation

### Research Note
Open-license repositories reviewed during research (OpenClipart, OpenGameArt, Kenney, Wikimedia Commons, Pixabay, Pexels) only offered cartoon/vector snow graphics, game tilesets, or opaque landscape photography rather than genuinely transparent, photorealistic UI snow-accumulation cutouts with unambiguous commercial licensing. To avoid low-quality cartoon graphics or ambiguous third-party stock licensing, custom photorealistic 3D studio snow renders were generated specifically for Yummerever, alpha-extracted with film-grade green-screen matting and despill, and optimized locally to transparent WebP.

### Local Assets

| Asset | Dimensions & Size | Description | Source & License |
| --- | --- | --- | --- |
| `public/christmas/navbar-snow-drift.webp` | 1920×86 px (~46.7 KB, transparent WebP) | Seamless horizontally tileable upper-edge snow ledge with flush top attachment, organic thickness variations, powdery overhangs, crisp sunlit white highlights, and subtle pale glacial-blue shading. | Custom photorealistic render generated for Yummerever; project-owned / unrestricted commercial use. |
| `public/christmas/button-snow-cap-1.webp` | 560×98 px (~13.8 KB, transparent WebP) | Asymmetric powdery snow cap (left-fuller drift) sharing identical snow texture and shading with the navbar. | Custom photorealistic render generated for Yummerever; project-owned / unrestricted commercial use. |
| `public/christmas/button-snow-cap-2.webp` | 560×89 px (~13.6 KB, transparent WebP) | Organic double-mound snow cap for wider primary CTA buttons. | Custom photorealistic render generated for Yummerever; project-owned / unrestricted commercial use. |
| `public/christmas/button-snow-cap-3.webp` | 560×100 px (~13.3 KB, transparent WebP) | Asymmetric powdery snow cap (right-fuller drift) for secondary primary CTA variety. | Custom photorealistic render generated for Yummerever; project-owned / unrestricted commercial use. |

## Phase 2 — Santa Hat on Login Button

### Research & Candidate Evaluation
- **Web sources evaluated**:
  - Wikimedia Commons (`File:Santa hat.svg`, `SuperTuxKart – Christmas hat.png` 64×64): flat vector clipart or low-resolution game icons—rejected.
  - Openverse / Rawpixel CC0 PNGs (`Santa Claus png sticker`, `Cartoon Santa`): full cartoon Santa characters rather than an isolated photorealistic velvet hat—rejected.
  - PNGimg: non-commercial CC BY-NC 4.0 license—rejected.
- **Studio photorealistic candidates evaluated**:
  - **Candidate A (Selected)**: Plush deep crimson velvet Santa hat with wispy white faux-fur trim, concave arched brim base tailored to cradle a pill button's rounded corner, natural velvet creases, and right-draping pom-pom tail.
  - **Candidate B (Rejected)**: Crushed velvet hat showing an open hollow interior cylinder along the bottom rim—felt floating rather than snugly perched on a button corner.

### Local Asset

| Asset | Dimensions & Size | Description | Source & License |
| --- | --- | --- | --- |
| `public/christmas/santa-hat.webp` | 384×296 px (~28.2 KB, transparent WebP) | Refined studio photorealistic deep crimson plush velvet Santa hat with sculpted fabric folds, full closed-underside fluffy white faux-fur brim cuff naturally sloped to cradle a rounded button corner, and right-draping pom-pom tail; dual-model chroma-key alpha-extracted and despilled with zero green fringe for crisp high-DPI rendering in both light and dark modes. | Custom photorealistic render generated for Yummerever; project-owned / unrestricted commercial use. |

## Phase 3 — Ambient Snowfall Dependencies

No external raster snow textures or third-party image assets are used for Phase 3. Snowflakes are 3 lightweight, custom inline 6-pointed crystalline SVG definitions (`components/christmas/snowflakeSprites.ts`, project-owned / unrestricted commercial use) in an icy sky-blue palette (`#BAE6FD`, `#7DD3FC`, `#E0F2FE`), pre-rasterized once to cached offscreen 64×64 sprites and rendered via tsParticles v4.6.0.

| Package | Version | License | Purpose |
| --- | --- | --- | --- |
| `@tsparticles/react` | `4.6.0` | MIT | Official React wrapper (`ParticlesProvider` + `Particles`) |
| `@tsparticles/engine` | `4.6.0` | MIT | Core particle engine and container lifecycle |
| `@tsparticles/basic` | `4.6.0` | MIT | Minimal base modules (circle, move, opacity, size, paint, out-modes) |
| `@tsparticles/updater-wobble` | `4.6.0` | MIT | Organic independent horizontal wobble motion |

## Phase 4 — Interactive 3D Golden Jingle Bell Cursor

### 3D Model Research & Evaluation
- **Poly Haven**: Inspected full public model catalog via API — no Christmas bell or jingle bell models available (`0` matches).
- **Poly Pizza**: Evaluated multiple CC0 / CC-BY 3.0 bell models (`xR1IsqFBIN` Bells, `cILuaO115Y` CC0 Bell, `ewEuBnM2IuT` Cat Bell): rejected because candidates were either low-poly faceted conical church bells or a blocky 10-sided flat-shaded sphere lacking realistic metallic detail and clean silhouette at 28–36 px cursor scale.
- **Sketchfab**: Downloadable CC-BY jingle bells require authenticated user login/API credentials for download.
- **Selected Implementation (Custom Procedural Three.js Model)**:
  - Sculpted a dedicated, jewel-grade procedural 3D spherical Christmas jingle bell in `components/christmas/jingleBellModel.ts` using the existing `three@^0.182.0` dependency (**0 new packages installed**).
  - Features: perforated hollow 18K metallic gold sphere (`MeshPhysicalMaterial` with micro-brushed roughness map, clearcoat, and custom studio light-tent PMREM environment), anti-aliased equirectangular cross-slit + 4 circular keyhole acoustic openings framed by raised metallic gold rim rings, double-crimped equatorial seam bead, dark burnished-bronze interior cavity with suspended inner clapper ball, sculpted crown collar & hanging eyelet pivot, and a crimson velvet ribbon bow matching Phase 2's Santa hat.
  - Zero external model HTTP requests, instant initialization, ~3,800 triangles, project-owned / unrestricted commercial use.
