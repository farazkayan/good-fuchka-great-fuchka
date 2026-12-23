# Task 017.8.1 — Furniture Naturalism & Grounding Pass Report

**Date:** 2026-12-22  
**Target:** Isolated Painterly 2.5D Phaser Restaurant Prototype (`/prototype-25d.html`, `src/prototype/restaurant25d/`)  
**Scope:** Visual grounding, measured foot anchors, multi-leg watercolor contact shadows, perspective-consistent scaling, natural café arrangement, decoration-mode feedback, and layout persistence — preserving the existing Maple Row architecture, lighting, floor/wall/counter surfaces, customer portrait, dialogue, and production Three.js renderer untouched.

---

## 1. Root Causes Diagnosed (Why the Furniture Looked Artificial in Task 017.8)

Pixel-level alpha inspection of the source furniture artwork (`furniture_bistro_default.png`, `furniture_upholstered_window_bench.png`, `plant_rubber_plant.png`, `plant_monstera_default.png`, and `rug_jute_default.png`) revealed **six concrete spatial and shading defects**:

1. **Severe chair-to-table scale mismatch (`24%` underscaled chairs):**
   - In the source painting `furniture_bistro_default.png`, the extracted connected components measure **`370 × 469 px`** (round bistro table) and **`321 × 531 px`** (left chair) / **`322 × 530 px`** (right chair) — the chairs are **13.2% taller** than the table.
   - Task 017.8 constrained `table_center` to `134 × 140` (`110 × 140` rendered) while capping `chair_center` at `88 × 120` (`72 × 120` rendered), shrinking chairs by **24%** relative to their paired table so chair backrests barely reached tabletop height.
2. **Per-instance `refFloorY` broke physical perspective consistency:**
   - Every table and chair previously set `refFloorY === initialY`, so dragging a back-row table to the center scaled it differently than the center table.
3. **Uniform guessed `artworkOriginY = 0.94` detached legs from the floor plane:**
   - In 3/4 perspective, a four-legged chair or splayed table contacts the floor across a vertical span of **20–30% of sprite height** (`ny = 0.752..0.989` for `bistro_table`, `0.774..0.983` for chairs, `0.691..0.988` for `window_bench`). Placing a uniform origin at `0.94` pushed rear legs far above the shadow and hung front legs below it.
4. **Generic pedestal/centered oval shadows missed actual leg tips:**
   - `ShadowRenderer`'s `table_round` assumed a central pedestal rather than a four-legged splayed bistro table, and `chair`/`bench` painted symmetric ellipses rather than localized contact crevices at each actual leg tip.
5. **Mirrored right-hand chairs (`flipX: true`) inverted directional lighting:**
   - `RestaurantAssetLoader` extracted only `topThree[0]` (left chair) and `topThree[1]` (center table) from `furniture_bistro_default.png` and discarded `topThree[2]` (the artist's hand-painted right-facing chair), forcing right-side chairs to mirror the left chair and invert Maple Row's upper-left sunlight highlights.
6. **Top-down flat braided jute rug (`rug_jute_default.png`) clashed with receding floor tiles:**
   - `rug_jute_default.png` is drawn straight top-down. Uniformly fitting it (`278 × 104` -> `146 × 104`) produced a nearly square vertical mat whose front edge collided with the foreground counter lip while ignoring the room's `y = 271` vanishing point.

---

## 2. Asset Origins, Foot Contacts & Scale Corrections

Created `src/prototype/restaurant25d/furnitureMetadata25d.ts` with pixel-measured grounding profiles and a **single unified canonical reference floor line (`CANONICAL_REF_FLOOR_Y = 520`)**:

| Asset Profile | Source Trimmed Size | Canonical Fit @ `y=520` | Measured Contact Centroid (`originX, originY`) | Measured Individual Foot / Base Contacts (`nx, ny`) |
| --- | --- | --- | --- | --- |
| `bistro_table` | `370 × 469` | `100 × 124` | `(0.498, 0.862)` | 4 splayed legs: `(0.184, 0.818)`, `(0.372, 0.981)`, `(0.606, 0.752)`, `(0.831, 0.897)` |
| `bistro_chair_left` | `321 × 531` | `84 × 137` | `(0.530, 0.870)` | 4 legs: `(0.114, 0.848)`, `(0.494, 0.983)`, `(0.566, 0.774)`, `(0.946, 0.873)` |
| `bistro_chair_right` | `322 × 530` | `84 × 137` | `(0.464, 0.870)` | 4 legs: `(0.046, 0.874)`, `(0.436, 0.774)`, `(0.500, 0.983)`, `(0.876, 0.848)` |
| `window_bench` | `879 × 742` | `162 × 138` | `(0.497, 0.828)` | 4 legs: `(0.050, 0.839)`, `(0.234, 0.988)`, `(0.749, 0.691)`, `(0.956, 0.792)` |
| `plant_rubber` | `622 × 921` | `88 × 130` | `(0.499, 0.954)` | Circular ceramic saucer (`widthRatio 0.40`): center `(0.499, 0.960)`, front rim `(0.499, 0.982)` |
| `plant_monstera` | `679 × 906` | `134 × 178` | `(0.487, 0.952)` | Circular terracotta saucer (`widthRatio 0.40`): center `(0.487, 0.958)`, front rim `(0.487, 0.982)` |
| `tabletop_condiments` | Atlas cell | `34 × 34` | `(0.500, 0.880)` | Base contact `(0.500, 0.900)` |
| `tabletop_chai` | Atlas cell | `28 × 28` | `(0.500, 0.880)` | Saucer contact `(0.500, 0.900)` |

- **Foot-aware walkable floor clamping:** `clampToWalkableFloor()` now accounts for each piece's measured `rearFootOffsetPx` and `frontFootOffsetPx`, guaranteeing that no rear leg climbs onto the `y = 456` rear wainscoting and no front leg steps past the `y = 563` foreground counter clearance line.

---

## 3. Multi-Leg Watercolor Shadow Improvements

Extended `src/game/customization/ShadowRenderer.ts` backward-compatibly with `getOrCreateFootprintShadow(...)`:

- **4-layer hand-painted plum-umber (`#3A241E`) composition** cached per `(profileId, quantizedWidth_4px, timeBand)`:
  1. Soft directional canopy/seat/tabletop cast shadow along Maple Row's sunlight vector (`dx: 0.44, dy: 0.89`), shorter and warmer in evening mode.
  2. Restrained under-frame ambient occlusion pool unifying the legs on the floor without muddy dark blobs.
  3. Per-leg subtle directional cast streaks for discrete multi-legged furniture.
  4. Flat, painterly elliptical contact crevices painted directly at every individual measured `(foot.nx * qW, foot.ny * qH)` leg tip or planter saucer base.
- **Tabletop prop grounding:** Parented tabletop accents (`wooden_condiment_caddy`, `chai_cup_and_saucer`) now render subtle tabletop contact shadows strictly above their parent table (`renderDepth - 0.025`) and strictly below the prop.
- **Zero per-frame shadow regeneration:** Quantized 4px cache buckets produced **0 misses / 900 hits (100.0% hit rate)** during the 15-second animated chair test and **0 misses** while static.

---

## 4. Arrangement, Rug Perspective & Interaction Refinements

- **Non-colliding dining groups (validated via Round-1 close-up critique -> Round-2 fix):**
  - Round-1 close-up inspection caught inner chair legs crossing `table_left` and `table_center`'s splayed outer legs at `±60..66 px`. Widening chair spacing to match the artist's non-colliding bistro stance (`±72..78 px` scaled by perspective, subtly staggered vertically by `±2..5 px` per seat) eliminated every leg-on-leg collision while keeping comfortable 98–108 px aisles between groups and full clearance from the customer doorway corridor (`x >= 378`).
- **1-point perspective-projected braided jute rug:**
  - Pre-baked once into a cached canvas trapezoid (`frontW = 292, backW = 232, height = 54`) aligned with Maple Row's receding floor tiles, paired with an alpha-matched rounded floor contact shadow (fixing square corner bleed caught in Round-1 close-up inspection) and a clean border of checkered tile visible in front of the counter.
- **Asset decision (no replacement PNGs needed):**
  - Every approved dining asset was retained intact. Exposing `topThree[2]` (`ensureBistroRightChairTexture()`) in `RestaurantAssetLoader.ts` recovered the artist's native hand-painted right-facing bistro chair without modifying any master image or generating replacement art.
- **Decoration Mode & position persistence:**
  - Added a subtle warm parchment/golden-ochre floor placement halo (`Decorate Mode` toggle + hover/drag cue) drawn on the floor plane beneath furniture legs, plus lightweight `localStorage` persistence (`gf_proto25d_layout_v1`) cleared cleanly by `Reset Furniture`.

---

## 5. Before & After Screenshots

All screenshots are saved directly in `docs/screenshots/task_017_8_1/`:

| Capture | File Path | What It Demonstrates |
| --- | --- | --- |
| **Before (Task 017.8 baseline)** | `docs/screenshots/task_017_8_1/before_desktop_daylight_1280x720.png` | Underscaled chairs, generic centered ovals, upright flat rug touching counter, bench/table crowding |
| **After — Full Desktop Daylight** | `docs/screenshots/task_017_8_1/after_desktop_daylight_1280x720.png` | 1:1 chair-to-table scale, native right chairs, perspective jute rug, multi-leg floor grounding, clean aisles |
| **After — Center Group Close-Up** | `docs/screenshots/task_017_8_1/after_closeup_center_group.png` | Rounded perspective rug contour shadow, 4-leg table/chair contact crevices, tabletop prop shadows, bench separation |
| **After — Chair & Table Grounding Close-Up** | `docs/screenshots/task_017_8_1/after_closeup_chair_table_grounding.png` | Zero leg collisions, individual painterly foot crevices on checkered tiles, ceramic plant saucer grounding |
| **After — Decoration Mode & Selection** | `docs/screenshots/task_017_8_1/after_decorate_selection.png` | Warm floor-plane placement rings and golden-ochre selection halo on `Center Dining Table` |
| **After — Moved Furniture & Depth Sorting** | `docs/screenshots/task_017_8_1/after_moved_depth_overlap.png` | `chair_center_l` occluding center table/props in front; `chair_left_r` cleanly occluded behind left table; live shadow tracking |
| **After — Debug Anchors Overlay** | `docs/screenshots/task_017_8_1/after_debug_anchors.png` | Sky-cyan measured foot-contact dots aligned dead-center on every leg tip, emerald centroids, coral sort baselines |
| **After — Evening Atmosphere** | `docs/screenshots/task_017_8_1/after_evening_1280x720.png` | Warm evening lighting coherence with evening-calibrated multi-leg shadows |
| **After — Mobile Viewport (`390×844`)** | `docs/screenshots/task_017_8_1/after_mobile_390x844.png` | Clean responsive scaling, zero clipping, zero debug UI |

---

## 6. Before vs After Performance Comparison

Measured on **production build** (`npm run build` + `vite preview --port 4175`, `1280×720`, `?clean=1&reset=1`, headless Chromium Phaser Canvas backend on identical container):

| Metric | Before (Task 017.8) | After (Task 017.8.1) | Delta / Verdict |
| --- | --- | --- | --- |
| **15s Animated Burst FPS** | `59.81 FPS` (`med 16.7ms`, `p95 16.8ms`, `max 33.3ms`) | **`59.98 FPS`** (`med 16.7ms`, `p95 16.7ms`, `p99 16.8ms`, `max 33.2ms`) | **+0.17 FPS (no regression)** |
| **Shadow Cache Misses (15s Animated)** | `0` | **`0`** (`900/900` = `100.0%` hit rate) | **Zero per-frame regen** |
| **Shadow Cache Misses (15s Static)** | `0` | **`0`** | **Zero idle work** |
| **Active Game Objects** | `60` | `64` | `+4` (2 tabletop shadows + selection halo/tag) |
| **Texture Count** | `49–50` | `57` | `+7` (native right chair + perspective rug + per-profile quantized shadows) |
| **Estimated Texture Memory** | `40.33 MB` | `40.99 MB` | `+0.66 MB` (+1.6%) |
| **Console / Page Errors** | `0` | **`0`** | Clean |

*(Note: During the consecutive 15–30s static window after the initial 15s burst, the container's gVisor CPU quota throttled rAF scheduling to 299 callbacks over 15s while every delivered frame remained `16.7ms` median / `16.8ms` max — matching the exact same container behavior documented in Task 017.8.)*

---

## 7. Automated Test & Build Results

- **Unit tests (`npm test`):** Full suite verified passing including 14/14 2.5D prototype tests (new tests validate unified `CANONICAL_REF_FLOOR_Y`, all measured foot contacts within `[0..1]`, every leg tip inside `[baseboardY..counterLipClearanceY]`, doorway corridor clearance, 4px footprint shadow quantization, and layout persistence round-trip/corruption handling).
- **TypeScript & production build:** `tsc --noEmit` and `npm run build` succeed cleanly with zero warnings or errors introduced.

---

## 8. Honest Remaining Weaknesses

1. **Window bench perspective angle vs horizontal center wainscoting:** `furniture_upholstered_window_bench.png` is painted at a noticeable left-to-right 3/4 angle (`ny = 0.988` front-left leg vs `0.792` front-right leg). Grounding all four legs with measured foot shadows and sizing it modestly beneath the center bay window makes it read much more solidly than before, though a bench painted more front-parallel to the rear window wall would align even more naturally with the horizontal wainscoting.
2. **Center table visual overlap against the window bench:** Because Maple Row's dining floor spans only `~100 px` vertically (`y = 466..563`), placing a center-front table in front of a center-rear window bench inevitably creates vertical silhouette overlap between the tabletop and the lower bench cushion. Wider chair spacing now keeps the chair backrests clear of the bench cushion, but removing or relocating the bench to a side bay would give the central table an unobstructed backdrop if future layout changes allow it.
3. **2.5D static sprite lighting when dragged across the room:** Furniture sprites carry baked hand-painted upper-left sunlight highlights (now consistent across both left and right chairs), so dragging a piece into the dimmer far-right corner does not dynamically re-light the wood grain—only the cached shadow and evening atmosphere grade respond to lighting state.
