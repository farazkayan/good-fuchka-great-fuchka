# Good Fuchka, Great Fuchka

A cozy hand-painted Bengali street-food shop simulation inspired by *Good Pizza, Great Pizza*. Take customer orders at Maple Row's counter, prepare crisp fuchka and doi fuchka platters in the kitchen, manage your day-end ledger, customize the restaurant interior, and tend the courtyard garden across all four seasons.

## Tech Stack

- **Game engine:** Phaser 4 (`4.3.0`)
- **Language & tooling:** TypeScript (`5.9`), Vite (`6.4`), `tsx` test runner
- **3D Renderer Prototype (isolated):** Three.js (`0.188`) hybrid 2.5D/3D architectural renderer
- **Package manager:** Bun (`bun.lock`) / npm-compatible scripts

## Quick Start

```bash
bun install        # or: npm install
bun run dev        # starts Vite dev server on http://localhost:3000
```

## Scripts

| Command | Purpose |
| --- | --- |
| `bun run dev` | Start the development server on port `3000` |
| `bun run build` | Type-check (`tsc --noEmit`) and build production bundle to `dist/` |
| `bun run preview` | Preview the production build locally on port `3000` |
| `bun run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `bun test` | Run the main Node/tsx gameplay test suite (`npm test` runs all 23 game test files) |
| `npx tsx --test src/prototype/restaurant3d/*.test.ts` | Run unit tests for the isolated Three.js prototype |

## Entry Points

- **`/` (`index.html`)** — Main Phaser game (title screen, loading, counter, prep kitchen, MyPad, shop, garden, customization, day-end receipt).
- **`/prototype-3d.html`** — Isolated Three.js hybrid 2.5D/3D restaurant prototype with modular PBR materials, day/night lighting, and side-by-side comparison controls. Not yet integrated into Phaser gameplay.

## Project Structure

```text
src/
  main.ts                  Main Phaser entry point
  game/
    assets/                Runtime asset manifest (assetManifest.ts)
    customers/             180-character roster, portrait manifest, order generator
    customization/         Wall/floor/counter surface compositor, anchors, catalogs
    day/                   Clock, economy simulation, ledger, seasonal calendar
    garden/                Courtyard garden catalog & economics
    mypad/                 In-game tablet (achievements, daily goals, reviews)
    patience/              Customer patience engine & reactions
    prep/                  Fuchka & Doi Fuchka preparation mechanics & recipes
    scenes/                Phaser scenes (Boot, Preload, MainMenu, Restaurant)
    shop/                  Upgrades, kitchen equipment, decorations, helpers
    state/                 Game state, save storage (export/import), settings
    ui/                    Overlays, HUD, dialogue bubble, recipe book
    views/                 Counter, customer sprite, prep view, backdrop
  prototype/
    restaurant3d/          Isolated Three.js hybrid 2.5D/3D room & PBR material system
  assets/
    images/                Source master28 sheets (FACE_001–045) & Task 017.6 base textures

public/assets/
  characters/portraits/    5,040 canonical WebP portraits (180 × 4 seasons × 7 expressions)
  environment/             Seasonal exteriors (4 × 4 times of day) & weather sprite atlases
  restaurant/              Approved interior shell, furniture, plants, lighting, windows,
                           masks, atlases, manifest, and generated Task 017.6 PBR materials
  backgrounds/             Courtyard garden background
  counter/, prep/, loading/, title/, dayend/, shop/, ui/
                           Runtime gameplay sprites and UI art

scripts/
  buildPrototypeMaterials.mjs     Generates seamless PBR albedo/normal/roughness maps
  generate-restaurant-masks.mjs   Generates surface masks from interior_shell_master.png
  extract_character_sheets.py     Extracts canonical character portraits & manifest
  sheet_overrides.json            Auditable portrait sheet reconciliation overrides
  Advanced_Real_ESRGAN_Upscaling_&_Batch_Processing.ipynb
                                  Colab GPU upscaling helper notebook

qa_output/                        Canonical visual baselines & Task 017.6 proof captures
docs/                             Maintenance reports (including REPOSITORY_CLEANUP_REPORT.md)
```

## Restaurant Material Library

The isolated Three.js prototype separates geometry from surface materials under `public/assets/restaurant/materials/generated/`:

- **Wood:** `wood_aged_oak`, `wood_dark_walnut`, `wood_honey_oak`, `wood_heritage_green`, `wood_shaker_wainscoting`, `wood_carved_wainscoting`
- **Brick & Plaster:** `brick_maple_heritage`, `brick_painted_cream`, `plaster_aged_lime`, `plaster_warm_terracotta`, `plaster_soft_sage`
- **Flooring:** `floor_warm_quarry_tile`
- **Accents Atlas:** `metal_accents_atlas` (2×2 padded atlas: antique brass, wrought iron, terracotta clay, glazed cream ceramic)
- **Contact Sheet:** `atlases/material_contact_sheet.jpg` (used in the prototype's in-app Materials modal)

To regenerate the material maps from the 6 base watercolor textures in `src/assets/images/` (requires ImageMagick `convert`), run:

```bash
node scripts/buildPrototypeMaterials.mjs
```

## Notes

- All gameplay saves live in browser `localStorage` with JSON export/import in Settings.
- See `docs/REPOSITORY_CLEANUP_REPORT.md` for the full cleanup audit and measured storage metrics.