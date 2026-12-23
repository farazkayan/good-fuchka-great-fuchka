# Task 017.8 — Painterly 2.5D Restaurant Renderer Evaluation Report

**Date:** 2026-12-22  
**Status:** Experimental Vertical Slice & Architecture Validation (**Production Three.js renderer was NOT replaced**)  
**Prototype Entry Point:** `/prototype-25d.html` (`src/prototype/restaurant25d/`)  
**Reference Production Entry Point:** `/index.html` (`ProductionRestaurant3DRenderer` + Phaser `RestaurantScene`) & `/prototype-3d.html`

---

## 1. Executive Summary

Task 017.8 built an isolated, zero-Three.js **Phaser 4.3.0 2.5D restaurant renderer** (`/prototype-25d.html`) using the game's existing approved hand-painted artwork, architectural geometry, surface compositor, watercolor shadow renderer, canonical customer portrait (`FACE_001` — *The Warm Neighbour*), and real `DialogueBubble`.

The goal was **not** to assume 2.5D is automatically superior, nor to replace production yet, but to construct a genuinely representative, high-craft prototype and compare **actual rendered visuals**, **production-build performance telemetry**, and **long-term architectural maintainability** honestly against the integrated Three.js restaurant renderer from Task 017.7.

**Bottom-Line Verdict:**
- **Visual Quality:** **2.5D clearly wins for this game's hand-painted watercolor aesthetic.** Because the room is composed directly from the illustrated architectural shell (`interior_shell_master.png`), perspective-warped wall/floor composites, watercolor contact shadows, and independent painted furniture, the restaurant looks like a single cohesive storybook illustration rather than a procedural-wood 3D box room with 2D sprites overlaid.
- **Performance & Memory:** **Nuanced — 2.5D wins decisively on memory, bundle weight, context simplicity, and continuous-animation throughput, while exposing two real bottlenecks that must be engineered deliberately before migration** (cold CPU surface-warp spikes of ~740–940 ms on first finish swap, and Phaser's unconditional 60 Hz full-canvas redraw causing CPU quota throttling on software Canvas fallback compared to Three.js's demand-driven static idle). **No physical desktop GPU or mid-range mobile device was available in this environment** — all timings were captured in headless Chromium on Linux gVisor with SwiftShader CPU emulation.
- **Architecture:** **2.5D is substantially simpler, cleaner, and better aligned with Good Fuchka, Great Fuchka's fixed-camera gameplay** (1 renderer, 1 coordinate space, 1 canvas, zero Three.js dependency, native Phaser pointer/drag hit-testing, direct reuse of existing customization & UI code).

---

## 2. Repository Inspection & Implementation Plan Summary

Inspection of the post-Task 017.7 codebase showed:
- Production runs a **dual-renderer stack**: `ProductionRestaurant3DRenderer` (Three.js WebGL `<canvas>` mounted beneath Phaser, demand-driven rendering, 58 draw calls / 2,968 triangles / ~87.8 MB VRAM at boot) plus Phaser 4.3.0 (`RestaurantScene` → `CounterView` → `CustomerSprite`, `DialogueBubble`, HUD, counter props) layered on top (`Phaser.CANVAS` capped at 15 FPS on software WebGL via `src/game/config.ts`).
- High-value 2.5D infrastructure **already existed** in `src/game/customization/`:
  - `RestaurantAssetLoader`: lazy image loader with runtime cropping for bistro tables/chairs, counter slabs, and atlas cells (`decor_atlas_01` / `decor_atlas_02`).
  - `SurfaceCompositor`: 19-panel projective homography wall compositing (preserving timber beams, brick, and window mullions), 1-point perspective floor projection (2×2 supersampled with low-frequency sunlight illumination transfer), and grain-preserving counter worktop/cabinet compositing.
  - `ShadowRenderer`: cached procedural watercolor `#3A241E` contact + directional floor shadows per furniture footprint (`chair`, `table_round`, `bench`, `plant`, `counter_prop`) and time-of-day band (`midday`, `evening`).
  - `wallGeometry.ts`, `restaurantAnchors.ts`, `renderBands.ts`, and `exteriorResolver.ts`: exact traced Maple Row vanishing point (`(640, 271)` in shifted 1280×720 stage coordinates), window bays, floor baseboards, and real Spring midday/evening exterior plates.

### What Was Reused vs Newly Built

| Area | Reused from Existing Codebase | Newly Built in `src/prototype/restaurant25d/` |
|---|---|---|
| **Artwork & Loader** | All approved assets in `public/assets/restaurant/`, `public/assets/counter/`, `public/assets/characters/`; `RestaurantAssetLoader`, `restaurantCatalog.ts`, `exteriorResolver.ts` | None duplicated; zero original assets modified |
| **Surfaces** | `SurfaceCompositor` (wall homography, 1-point perspective floor, counter slab/cabinet composites), `wallGeometry.ts`, `restaurantAnchors.ts` | Independent surface-update wiring (`setWallFinish`, `setFloorFinish`, `setCounterFinish` touch only the changed surface) |
| **Shadows** | `ShadowRenderer` (cached watercolor footprint textures + cache hit/miss telemetry) | Unified floor-shadow band (`6.50..6.85`) strictly above rugs (`6.0`) and strictly below all upright floor furniture (`9.0..12.8`) so rear shadows never overlap front chairs |
| **Spatial Floor & Sorting** | `RENDER_BANDS`, `getTracedFloorTopY`, `MEASURED_VANISHING_POINT` | `floorModel25d.ts` (walkable polygon clamping, doorway corridor clearance, calibrated 1-point perspective scaling, 14 independent floor & parented tabletop objects with explicit floor-contact anchors) & `depthSorter25d.ts` (pure deterministic Y-depth sorter with parent-before-tabletop-child ordering and flicker-free tie-breaking) |
| **Lighting & Atmosphere** | Real Spring midday & blue-hour evening exterior plates | `atmosphere25d.ts`: 3 pre-cached procedural lighting textures created once (`640×360` window sun shafts, shared `256×256` warm pendant/sconce glow, `640×360` twilight peripheral wash with warm dining center cutout) — zero per-frame blur filters |
| **Gameplay Compatibility** | Real canonical `CustomerSprite` (`FACE_001`) + real `DialogueBubble` at production coordinates `(842, 184)` + real foreground counter props (POS, tip jar, spice caddy) | Interactive floor drag-and-drop (live floor clamping, perspective scale, shadow tracking, parented tabletop tracking, immediate Y-depth re-sort), external dev control panel (`prototype-25d.html`), and toggleable `DebugAnchorsOverlay25D` |
| **Tests & Telemetry** | Existing `npm test` suite untouched | `benchmarkMetrics.ts` + `restaurant25d.test.ts` (10 unit tests covering floor clamping, perspective scaling, dynamic chair-behind-table occlusion flip, tie-breaking, shadow band isolation, telemetry math, and static verification of zero Three.js imports) |

---

## 3. Visual Assessment (Honest Comparison)

Clean screenshots were captured and visually inspected across desktop (`1280×720`, debug OFF), evening + independently swapped wall/floor/counter finishes, live furniture drag + Debug Anchors overlay, mobile (`390×844`), and the current production Three.js restaurant reference:
- `docs/screenshots/task_017_8/25d_desktop_daylight_1280x720.png`
- `docs/screenshots/task_017_8/25d_evening_swapped_1280x720.png`
- `docs/screenshots/task_017_8/25d_drag_debug_1280x720.png`
- `docs/screenshots/task_017_8/25d_mobile_390x844.png`
- `docs/screenshots/task_017_8/prod_threejs_reference_1280x720.png`

### Where 2.5D Looks Clearly Better Than the Current Three.js Room
1. **Hand-Painted Artistic Cohesion:** The timber ceiling rafters, curved knee-braces, weathered plaster-and-brick side walls, wooden entry door with transom, and illustrated oak counter cabinet preserve authentic watercolor brushwork and delicate ink outlines. By contrast, the production Three.js room (`/?autostart=1`) visibly reads as procedural-wood UV boxes with flatter straight edges, shinier vertical timber columns, and a noticeably brighter, flatter lower floor.
2. **Furniture & Character Integration:** The 3 staggered dining tables, 6 independent chairs, upholstered banquette bench, braided jute rug, 2 potted plants, tabletop condiment caddy & chai cup, antique brass left wall sconce, right chalkboard, foreground counter props, and `FACE_001` customer all share the exact same illustrated line weight, color temperature, and watercolor shadow language.
3. **Independent Surface Customization Without Overpainting Architecture:** Switching to *Dusty Blue Beadboard* walls, *Terracotta Quarry* floor, and *Heritage Green* counter preserves every timber arch, window mullion, baseboard, and shadow cleanly.
4. **Cohesive Daylight vs Evening Atmosphere:** Swapping to Evening pairs the real Spring blue-hour streetlamp exterior with warm tungsten halos under all three copper pendants, a glowing antique brass left sconce, soft floor bounce pools, and a warm-center twilight wash — without flat muddy tinting.
5. **Verified Dynamic Grounding & Occlusion:** Real pointer-dragging `chair_center_l` from `y = 548` behind `table_center` (`y = 552`) to `y = 518` smoothly shrunk the chair via perspective scaling, moved its watercolor shadow in lockstep, and flipped its render depth (`z = 11.05`) cleanly behind both `table_center` (`z = 12.22`) and its parented tabletop chai cup (`z = 12.80`).

### Honest Visual Limitations of the 2.5D Prototype
1. **Fixed Single-Viewpoint Perspective:** Because architectural walls and furniture sprites are painted from Maple Row's fixed front-facing camera, 2.5D cannot support free 3D camera orbit or dramatic dynamic shadow-casting across 3D furniture silhouettes (shadows are artist-directed grounded contact + directional footprints, not raytraced/shadow-mapped projections).
2. **Perspective Scaling vs Sprite Distortion Limits:** Moving a chair across the walkable floor (`y = 466..560`) works very convincingly with damped perspective scaling (`0.74..1.24`), because all dining furniture stays within Maple Row's shallow dining depth band. Extreme foreground-to-horizon zooms would expose 2D perspective angle differences.
3. **Flat Lighting on 2D Sprites in Evening Mode on Canvas Fallback:** During benchmarking we discovered that calling Phaser's per-sprite `setTint()` on 25+ sprites is zero-cost on WebGL (vertex attribute) but prohibitively expensive on Phaser's CPU `Canvas` fallback. We therefore guard per-sprite tinting to `WebGL` and rely on the cached `eveningGradeImage` overlay on `Canvas`, which looks good and warm, though WebGL vertex tinting integrates slightly deeper into foreground counter props.

---

## 4. Production-Build Performance Benchmark

### Test Methodology & Environment Disclosure (Critical Caveats)
- **Build:** Minified production build (`npm run build` → `dist/`) served locally via `vite preview` (`127.0.0.1:4175`) for all targets.
- **Browser & Viewport:** Same headless Chromium instance (`playwright-cli`), identical `1280×720` viewport, `devicePixelRatio = 1`, 3-second warm-up after scene ready, followed by **60-second** measurement windows collecting every `requestAnimationFrame` delta via `performance.now()`.
- **Hardware / Software Environment:** Linux `4.19.0-gvisor` `x86_64`, 4 vCPU container, 4.0 GiB RAM, **no hardware GPU** (WebGL runs on **SwiftShader CPU software emulation**, 2D Canvas runs on CPU Skia).
- **Explicit Mobile Disclaimer:** **No physical mid-range mobile device or hardware GPU was available to test.** All frame-time numbers below reflect software CPU rendering in a gVisor container and must NOT be misrepresented as physical phone GPU FPS. Bundle size, texture count, estimated texture memory, draw calls, and architectural overhead are hardware-independent.

### Head-to-Head Benchmark Results (Production Build, `1280×720`)

| Metric | 2.5D Phaser (`prototype-25d.html?clean=1`, Canvas, Static 60s) | 2.5D Phaser (`?clean=1&animated=1`, Canvas, Animated 60s) | 2.5D Phaser (Canvas, Animated 15s Burst: Day / Eve) | 2.5D Phaser (`?renderer=webgl`, SwiftShader, Static 15s) | Prod Three.js + Phaser (`/?autostart=1`, Static 60s) | Prod Three.js + Phaser (`/?autostart=1`, Active Decorate 60s) | Isolated Three.js (`prototype-3d.html`, Active 40 Swaps 60s) |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Average FPS** | 22.79* | 24.12* | 59.81 / 60.04 | 3.21 | 59.94† | 59.90† | 59.55† |
| **Mean Frame Time** | 43.87 ms* | 41.45 ms* | 16.7 / 16.7 ms | 311.79 ms | 16.68 ms | 16.69 ms | 16.79 ms |
| **Median Frame Time** | **16.7 ms** | **16.7 ms** | **16.7 / 16.7 ms** | 300.0 ms | 16.7 ms | 16.7 ms | 16.7 ms |
| **P95 Frame Time** | **16.8 ms** | **16.8 ms** | **16.8 / 16.8 ms** | 416.7 ms | 16.7 ms | 16.8 ms | 16.7 ms |
| **P99 Frame Time** | **16.8 ms** | **16.8 ms** | — | — | 16.8 ms | 16.8 ms | 16.8 ms |
| **Peak / Max Spike** | 4,333.2 ms* | 4,333.2 ms* | 33.3 / 16.8 ms | 566.6 ms | 33.4 ms | **99.9 ms** (1 Three.js render) | **100.1 ms** (4 frames >50ms) |
| **Frames > 33.4 ms** | 11 / 1,368 | 12 / 1,486 | 0 / 898 | 48 / 48 | 1 / 3,596 | 1 / 3,595 | 9 / 3,574 |
| **Active Objects / Draw Calls** | 60 Phaser objs (14 floor) | 60 Phaser objs (14 floor) | 60 Phaser objs | 60 Phaser objs | 58 Three.js calls + Phaser UI | 58 Three.js calls + Phaser UI | 88 Three.js calls (3,114 tris) |
| **Texture Count** | **49** | **50** (62–68 after swaps) | 49 / 62 | 48 | 54 (Three.js) + Phaser | 54 (Three.js) + Phaser | **100** (after 40 swaps) |
| **Est. Texture Memory** | **~40.3 MB** | **~40.3–55.2 MB** | ~40.3–44.3 MB | ~40.05 MB | **~87.8 MB** (3D only) | **~87.8 MB** (3D only) | **~175.7 MB** |
| **Extra Renderer JS Bundle** | **39.6 kB (11.9 kB gz)** | **39.6 kB (11.9 kB gz)** | 39.6 kB | 39.6 kB | **+635.9 kB (+160.3 kB gz)** | +635.9 kB | +635.9 kB |

> **Important Notes on `*` and `†`:**
> - **`*` Why 2.5D Canvas dropped after ~18s in the 60s container run (`framesPer10sBucket: [598, 489, 88, 115, 106, 90]`):** 99.2% of frames hit **16.7–16.8 ms (60 FPS)** — both static and continuously animated — with **zero measurable cost from animating furniture, shadows, customer breathing, and pendant glows**. However, Phaser's default loop unconditionally redraws all 60 `1280×720` Canvas2D sprites 60 times/second on CPU, exhausting the gVisor container's CPU burst quota around `t = 18s` and triggering ~4.3s CFS quota pauses.
> - **`†` Why Three.js showed ~60 FPS in static & sparse-click 60s tests:** Both `ProductionRestaurant3DRenderer` (`renderCount: 1 → 1` over 60s static; `1 → 2` when opening Decorate) and `prototype-3d.html` are **demand-driven** — they submit **0 draw calls** on idle frames, and production `src/game/config.ts` additionally throttles Phaser to **15 FPS** on SwiftShader. Whenever Three.js *does* render a single frame on SwiftShader (`818×460` or `917×516`), that single frame spikes to **~100 ms** (`~10 FPS` ceiling for continuous 3D animation on SwiftShader).

### Cold vs Cached Customization Swap Latency (2.5D Prototype, CPU)
Measured directly on the production build during live switching:
- `setAtmosphere('evening')` (first load of evening exterior PNG + 12 evening shadow textures): **996.8 ms**
- `setWallFinish('interior_wall_dusty_blue_beadboard')` (first load + 19-panel projective homography warp): **742.9 ms**
- `setFloorFinish('interior_floor_terracotta_quarry')` (first load + 2×2 supersampled 1-point perspective warp): **801.5 ms**
- `setCounterFinish('counter_finish_forest_green')` (first load + grain-preserving slab & cabinet composite): **937.2 ms**
- `setAtmosphere('daylight')` (cached repeat switch): **0.3 ms**

### Observed Performance Bottlenecks (Both Approaches)
1. **2.5D Bottleneck #1 — Unconditional 60 Hz Full-Room Overdraw:** Redrawing static layers (exterior, glass sheen, architectural shell, wall composite, floor composite, rug, chalkboard, counter cabinet & slab) every frame wastes mobile fill-rate and CPU on software renderers. Baking static architectural + surface layers into a single cached offscreen composite whenever finishes change would cut active full-screen sprite blits from ~60 down to ~22 and drastically reduce mobile GPU fill-rate and battery draw.
2. **2.5D Bottleneck #2 — Synchronous Main-Thread Surface Homography Warps (`SurfaceCompositor`):** First-time wall/floor/counter switches block the main thread for ~740–940 ms on CPU while computing per-pixel projective warps. Moving warps to an offscreen worker (or caching/pre-generating at lower supersample scale for mobile) would eliminate customization hitching.
3. **2.5D Bottleneck #3 — Software Canvas `setTint()` Trap:** Confirmed experimentally — per-sprite `setTint()` on `Phaser.CANVAS` causes multi-second software re-blitting stalls and must remain WebGL-only.
4. **Three.js Bottleneck #1 — Texture VRAM Growth:** Booting at **~87.8 MB** (plus Phaser) and climbing to **~175.7 MB (100 textures)** after cycling finishes is a major crash/OOM risk on mid-range mobile browsers (especially iOS Safari WebKit tab memory ceilings).
5. **Three.js Bottleneck #2 — Dual-Context & Bundle Overhead:** Shipping Three.js (`+636 kB` minified / `+160 kB` gzip), maintaining two synchronized canvases (`ProductionRestaurant3DRenderer` + Phaser), and paying ~100 ms per software WebGL render adds substantial complexity and mobile GPU/thermal overhead for a fixed-camera 2D-gameplay café.

---

## 5. Architectural Assessment

### Maintainability & Gameplay Compatibility
- **Single-Engine Simplicity:** Everything — room architecture, surfaces, furniture, grounded shadows, lighting, customers, dialogue bubbles, HUD, and future interactive dining guests — lives in **one Phaser scene graph** and **one logical `1280×720` coordinate space**. There is no dual-canvas CSS alignment, no 3D-to-2D viewport projection bridge, and no WebGL context contention.
- **Native Interactivity:** Floor furniture dragging, hover feedback, hit testing, dynamic Y-depth occlusion, and parented tabletop props required only ~650 lines of clean TypeScript (`floorModel25d.ts` + `depthSorter25d.ts` + `atmosphere25d.ts`) and 0 external libraries.
- **Direct Production Reuse:** `RestaurantAssetLoader`, `SurfaceCompositor`, `ShadowRenderer`, `CustomerSprite`, `DialogueBubble`, `restaurantCatalog.ts`, and `exteriorResolver.ts` dropped directly into `Restaurant25DScene` without modifying a single production file.
- **What Remains Before Any Production Migration:**
  1. Static background layer baking (combine exterior + glass + shell + wall + floor + rug into 1 cached backdrop texture on surface/time change to cut mobile fill-rate by ~3×).
  2. Support all remaining customization categories from `RestaurantCustomizationState` (all 3 window treatments across all 3 bays, multiple wall art slots, seasonal bunting, ceiling pendant swaps, counter runners, and dynamic user-placed furniture persistence).
  3. Smooth time-of-day transitions across Morning → Midday → Golden Hour → Evening (currently prototype validates Daylight + Evening).
  4. Async/chunked `SurfaceCompositor` warping (or 1× instead of 2×2 supersampling on mobile) so first-time finish swaps stay under ~150 ms.
  5. Real-device benchmark pass on at least one physical mid-range Android & iOS browser (testing Phaser WebGL on real mobile GPU).

---

## 6. Final Decision Gate

### 1. Visual Question
> **Does the 2.5D restaurant clearly look better and more cohesive with the game's hand-painted art direction than the current Three.js restaurant?**

**Yes — decisively.** Inspecting the rendered `1280×720` captures side-by-side (`task_017_8_25d_desktop_1280x720.png` & `task_017_8_25d_evening_swapped.png` vs `/?autostart=1`), the 2.5D renderer preserves the authentic illustrated timber architecture, weathered brick/plaster character, warm hand-painted counter woodwork, cohesive watercolor shadows, and seamless integration with the customer portrait and UI. The Three.js room looks noticeably more rigid and CG-procedural by comparison.

### 2. Performance Question
> **Is it demonstrably faster, smoother and lighter on the tested setup, and does its resource profile look healthier for mobile?**

**Partially yes — with an important honest distinction:**
- **Resource & Mobile Profile: Clearly healthier.** 2.5D cuts initial texture memory by **>50%** (`~40.3 MB` vs `~87.8 MB` 3D-only; `~55 MB` vs `~175.7 MB` after finish swaps), eliminates **~636 kB (`160 kB` gzip)** of Three.js bundle weight, eliminates the second canvas/WebGL context, and achieves **60.0 FPS (`16.7 ms` median, `16.8 ms` p95)** during continuous animated motion bursts where continuous Three.js SwiftShader rendering drops to ~10 FPS (`~100 ms/frame`).
- **Sustained Static Idle Caveat on CPU Fallback:** Because production Three.js is demand-driven (0 idle renders) and production Phaser caps itself to 15 FPS on SwiftShader, production held 59.9 FPS over 60s static in this gVisor container, whereas unconstrained 60 Hz 2.5D Canvas hit container CPU throttling after ~18s (dropping 60s average to `22.8–24.1 FPS` despite `16.7 ms` median). Adding **static-layer baking** (and/or demand-aware static optimization) plus **reducing cold `SurfaceCompositor` warp latency** will close that gap completely. Physical mid-range mobile GPU testing still needs to be confirmed on real hardware.

### 3. Architecture Question
> **Is it clean and maintainable enough to serve as the long-term restaurant renderer for Good Fuchka, Great Fuchka?**

**Yes.** The architecture is cleanly layered (`floorModel25d.ts`, `depthSorter25d.ts`, `atmosphere25d.ts`, `debugOverlay25d.ts`, `Restaurant25DScene.ts`), unit-tested (`restaurant25d.test.ts`), requires zero Three.js code, reuses the existing asset/surface/shadow/character/UI systems natively, and makes future dining-room gameplay features (seated customers, furniture rearranging, interactive decor) significantly simpler to build and debug than maintaining a synchronized Three.js + Phaser hybrid stack.

### Recommendation
**Recommend proceeding to a dedicated follow-up task (Task 017.9 — Production 2.5D Migration & Mobile Optimization)** once the user reviews the prototype (`/prototype-25d.html`) and screenshots, specifically incorporating:
1. Static backdrop composite caching (slashing per-frame sprite overdraw on mobile),
2. Faster/chunked `SurfaceCompositor` material warps,
3. Full customization parity (all 3 window bays, wall art, seasonal decor, persisted layout), and
4. Verification on a real mobile device before retiring `ProductionRestaurant3DRenderer` and removing `three`.
