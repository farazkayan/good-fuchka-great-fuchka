# Task 017 — Phase 0 Baseline Audit & Technical Diagnosis

## 1. Environment & Verification Baseline
- **Repository state**: Workspace container has no `.git` metadata directory (`git status` reports non-git workspace); working directory is `/app/applet`.
- **Runtime stack**: Phaser 4.3.0 (Canvas renderer), TypeScript 5.8+, Vite 6.x, logical game resolution `1280×720` (`Phaser.Scale.FIT`, centered).
- **Launch & verification commands**:
  - Unit tests: `npm test` (`tsx --test` — baseline **139/139 passing**, 0 failures).
  - Type check: `npx tsc --noEmit` (baseline **0 errors**).
  - Production build: `npm run build` (`tsc --noEmit && vite build`).
  - Dev server: managed on `http://localhost:3000` (HMR disabled; restart required after edits).
- **Approved Asset Library**: `public/assets/restaurant/asset-manifest.json` lists **48 original assets** (3 architectural layers, 14 seamless materials, 29 individual sprites, 2 `4×4` atlases = 76 selectable items). `interior_shell_master.png` (`2720×1530`) is the sole approved interior shell. All 48 master files remain untouched.

## 2. Measured Native Asset & Shell Geometry
Direct pixel/alpha inspection of original master assets established:
- **`interior_shell_master.png` (`2720×1530` → `1280×720` unshifted)**:
  - Doorway glass cutout: `x=198..293, y=234..539` (`96×306`).
  - Left window bay cutout: `x=380..566, y=240..498` (`187×259`).
  - Center window bay cutout: `x=624..821, y=240..498` (`198×259`).
  - Right window bay cutout: `x=884..1067, y=239..497` (`184×259`).
  - Back-wall wainscoting floor junction: `y=576` across `x=140..1140`.
  - Side baseboard ink lines: Left `(10, 621) → (138, 576)` (slope `-0.3516`), Right `(1140, 576) → (1270, 623)` (slope `+0.3615`).
  - **True measured 1-point perspective vanishing point** (unshifted `1280×720`): **`(x = 640, y = 397)`** — whereas current `SurfaceCompositor.ts` guessed `vanishY = 285` (off by **112px**!).
- **`counter_slab_oak_default.png` (`2720×1530`)**:
  - Opaque alpha bounds: `minX=102, minY=553, maxX=2617, maxY=978` (`2516×426`).
  - Has angled wooden end-caps on left/right edges, leaving ~48 logical px of transparent gap on each side when drawn at full width.
- **`furniture_bistro_default.png` (`1024×1024`)**:
  - 2D connected-component alpha segmentation confirms **3 cleanly disconnected objects**:
    1. Left oak chair: `[48, 278 .. 359, 800]` (`312×523`)
    2. Center round oak table: `[330, 364 .. 691, 824]` (`362×461`)
    3. Right oak chair: `[663, 279 .. 976, 800]` (`314×522`)
  - Can be cleanly split into independent runtime-cropped textures without touching the master file.
- **Window treatments (`1024×1024` each)**:
  - `window_sage_linen_curtains.png`: full-height parted drapes (`875×840`) with open center view; should hang from top rod at window head.
  - `window_terracotta_gingham_curtains.png` (`788×609`) & `window_lace_cafe_curtains.png` (`877×635`): café half-curtains with rod/brackets; should mount across the lower/mid bay so upper transom & exterior skyline stay bright and open.
  - `window_bamboo_roman_blind.png` (`761×833`): rolled bamboo top shade; should mount from the window head and hang partially down (preserving exterior view below).

## 3. Reproduced Visual & Architectural Defects (Before Screenshots)
Captured in `qa_output/task017/baseline_01_gameplay_desktop.png`, `baseline_02_decor_desktop.png`, `baseline_03_decor_mobile.png`, and `baseline_masks.png`:

1. **Under-furnished, empty dining room** (`src/game/customization/restaurantAnchors.ts`):
   - Default layout places only **1** `furniture_bistro_default` set (`dining_center_set`), leaving both the left window bay and right window bay empty.
   - Only 2 table anchors exist in total (`dining_center_set`, `dining_right_table`), preventing a naturally populated multi-table café.
2. **Cramped vertical floor depth** (`restaurantAnchors.ts`):
   - `SHELL_OFFSET_Y = -108` with `COUNTER_SLAB_TOP_Y = 544` leaves only `74px` of floor height (`y=470..544`) between wainscoting and counter, making staggered multi-row dining tables impossible without overlapping or floating.
3. **Detached, floating counter slab + flat vector cabinet apron** (`RestaurantAssetLoader.ts`, `RestaurantBackdrop.ts`):
   - Drawing `counter_slab_oak_default.png` across `sx=0..2720` leaves dark transparent corner gaps on both left and right edges, so it reads as a floating tabletop instead of a continuous edge-to-edge (`0..1280`) foreground service counter.
   - Below the slab lip, `drawCounterCabinetApron()` draws flat Phaser `fillRect`/`fillRoundedRect` vector rectangles rather than an illustrated watercolor timber cabinet front.
4. **Ghostly counter props in Decoration Mode** (`RestaurantBackdrop.ts`):
   - Setting `prop.setAlpha(0.38)` leaves translucent faded smudges of the POS register and tip jar hovering along the counter edge during decorating.
5. **Wall & floor mask inaccuracies + distorted floor perspective** (`scripts/generate-restaurant-masks.mjs`, `SurfaceCompositor.ts`):
   - `baseline_masks.png` confirms HSV plaster classification leaks teal speckles into pale mortar inside exposed brick patches on both side walls and misses plaster reveals beside the center window bay.
   - Floor mask bleeds ~3px onto the left/right side timber baseboards and post bases.
   - Floor projection uses guessed `vanishY = 285` instead of the measured `vanishY = 397`, squashing perspective recession.
6. **Single-bay window treatment default & rigid single-slot anchor map** (`customizationTypes.ts`, `customizationManager.ts`, `DecorationModeOverlay.ts`):
   - Equipping a window treatment applies only to one bay (`window_bay_left`) instead of a coordinated 3-window group across all 3 matching storefront bays.
   - Fixed `Record<anchorId, itemId>` lacks first-class multi-instance / group placement support.
7. **Desktop Decoration Shelf obscures the foreground counter** (`src/styles/decorationMode.css`):
   - Fixed `height: 218px` bottom shelf buries nearly the entire foreground counter (`y=544..720`) while browsing, preventing players from judging the full room composition and counter finishes live.
8. **Generic shadows & non-y-sorted anchor depths** (`RestaurantBackdrop.ts`):
   - All grounded items share identical generic elliptical shadows and static anchor depths instead of footprint-specific shadows and proper y-sorted depth/occlusion.

## 4. Sound Systems Retained & Preserved
- `restaurantCatalog.ts` direct manifest integration (`48/48` assets, `76` catalog items, `32` atlas cell crops with `safeTopPadPx`).
- `exteriorResolver.ts` 16-plate Maple Row season × time-of-day exterior system.
- `customizationManager.ts` integer-paisa atomic purchase accounting, preview/draft/saved/ownership separation, 3-slot named presets, and unsaved exit protection.
- `RestaurantScene.ts`, `CounterView.ts`, `saveStorage.ts` (v5 persistence, active-shift snapshot, After-Hours Shop, MyPad, Recipe Book, Garden, Settings, pause isolation, query test parameters).
