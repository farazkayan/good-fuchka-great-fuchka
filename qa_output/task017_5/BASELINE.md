# Task 017.5 — Phase 0 Architectural Surface & Material Rendering Baseline

## Environment & Runtime Verification
- **Repository**: `farazkayan/good-fuchka-great-fuchka` (local workspace; no `.git` metadata directory present in container sandbox, verified via `git rev-parse HEAD`).
- **Stack**: Phaser `4.3.0`, TypeScript `5.9.3`, Vite `6.4.6`.
- **Runtime Renderer (verified in Chromium console)**: `Phaser v4.3.0 (Canvas | Web Audio)` (Headless Chromium SwiftShader software-WebGL fallback selects `Phaser.CANVAS`, `1280×720` backing buffer; hardware GPU clients use `Phaser.AUTO` at `RENDER_SCALE = 2`).
- **Logical Resolution & Scaling**: `1280 × 720`, `Phaser.Scale.FIT` + `Phaser.Scale.CENTER_BOTH` inside `#phaser-stage`.
- **Master Shell**: `public/assets/restaurant/architecture/interior_shell_master.png` (`2720 × 1530`, 16:9 RGBA, 16.66% true transparent openings, untouched).
- **Glass Sheen Overlay**: `public/assets/restaurant/architecture/glass/window_glass_sheen_overlay.png` (`2720 × 1530`, 15.19% semi-transparent pane glints, untouched).
- **Counter Master**: `public/assets/restaurant/architecture/counter_slab_oak_default.png` (`2720 × 1530`, untouched).

## Baseline Commands & Results
- `npm test`: **140/140 passed** (22 test files, 0 failures).
- `npx tsc --noEmit` (`npm run lint`): **0 errors**.
- `npm run build` (`compile_applet`): **Succeeded**.

## Baseline Screenshots Captured (Pre-017.5 Overhaul)
- `qa_output/task017_5/baseline_beadboard_desktop.png` (`1440×900` Room View, Dusty Blue Beadboard)
- `qa_output/task017_5/baseline_sage_wall_desktop.png` (`1440×900` Room View, Sage Botanical Wallpaper)
- `qa_output/task017_5/diag_grid.png` (`1280×720` coordinate grid overlay over `interior_shell_master.png`)
- Prior Task 017 captures verified in `qa_output/task017/`: `r2_01_gameplay_default_desktop.png`, `r2_02_room_view_default_desktop.png`, `r2_03_decor_expanded_desktop.png`, `04_walls_apricot_desktop.png`, `05_walls_floral_desktop.png`, `06_floor_herringbone_desktop.png`, `07_floor_encaustic_desktop.png`, `08_counter_green_enamel_desktop.png`, `09_windows_linked_sage_desktop.png`, `10_windows_linked_gingham_desktop.png`, `r2_11_styled_garland_desktop.png`, `12_reloaded_persisted_desktop.png`, `r2_13_mobile_room.png`, `r2_14_mobile_expanded.png`, `mask_qa_wall.png`, `mask_qa_floor.png`, `mask_qa_counter.png`.

## Diagnosed Baseline Visual Defects (To Fix in Task 017.5)
1. **[P0 — Wall Coverage Fragmentation]**: `scripts/generate-restaurant-masks.mjs` defines `wall_plaster_mask.png` via HSV/color thresholds (`isBrick`, `plasterEligible`) + connected components. In `baseline_beadboard_desktop.png` and `baseline_sage_wall_desktop.png`, non-default wall finishes only cover jagged peeling-plaster scraps on the left/right walls while old peeling brick patches and the shaded upper-inner left bay remain uncovered, and small speckles leak onto right-wall bricks.
2. **[P0 — Substrate & Crack Bleed-Through + Flat Wall Projection]**: `SurfaceCompositor.getOrCreateWallComposite()` multiplies raw `shellLum` pixel-for-pixel and retains pixels `< 0.34` at partial alpha, imprinting old plaster cracks and stains directly through wallpaper/beadboard, while tiling wall textures flat in screen-space instead of per-plane perspective (vertical beadboard grooves do not recede along left/right side walls).
3. **[P1 — Floor Old-Plank Seam Bleed & Missing Material Response]**: `SurfaceCompositor.getOrCreateFloorComposite()` multiplies raw `shellLum`, transferring old wooden floorboard plank seams onto Checkerboard, Encaustic, Terracotta, and Slate tile floors; all five floors receive identical specular/matte treatment with no supersampling toward the rear wall.
4. **[P1 — Generic Oval Furniture Shadows Without Consistent Light Direction]**: `RestaurantBackdrop.drawGroundedShadow()` draws flat `Phaser.Graphics` ellipses centered directly under each table/chair/plant with no soft watercolor falloff, no foot-point contact anchoring, and no consistent directional cast shadow matching the storefront daylight shafts.
5. **[P1 — Counter Grain Bleed & Undifferentiated Material Specular]**: `SurfaceCompositor.getOrCreateCounterComposite()` multiplies raw oak `baseLum`, transferring oak grain streaks onto Ivory Marble and Charcoal Soapstone, without material-specific sheen/roughness profiles.
6. **[P2 — Subtle Glass Glazing & Scattered Magic Depth Numbers]**: `window_glass_sheen_overlay.png` uses a fixed `0.52` alpha without time-of-day response; render depths are numeric literals scattered across `RestaurantBackdrop.ts` and `restaurantAnchors.ts` instead of named render bands.
