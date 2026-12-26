# Good Fuchka, Great Fuchka

A cozy hand-painted Bengali street-food shop simulation inspired by *Good Pizza, Great Pizza*. Take customer orders at Maple Row's counter, prepare crisp fuchka and doi fuchka platters in the kitchen, manage your day-end ledger, upgrade the kitchen, and tend the courtyard garden across all four seasons.

## Tech Stack

- **Game engine:** Phaser 4 (`4.3.0`)
- **Language & tooling:** TypeScript (`5.9`), Vite (`6.4`), `tsx` test runner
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
| `npm test` | Run the full Node/tsx gameplay test suite |

## Seasonal Dining Rooms

The dining room is a painted background chosen from the season (7 days each, starting in spring) and the time of day:

| Slot | From |
| --- | --- |
| Morning | opening (12:00 PM) |
| Afternoon | 1:00 PM |
| Evening | 5:00 PM |
| Night | 7:30 PM |

- Runtime images live in `public/assets/restaurant/seasonal/` and are built from the original JPGs with `python scripts/build_seasonal_backgrounds.py`.
- Spring Morning and Winter Morning have no artwork yet; the same season's afternoon is shown instead. If an image fails to load, `default.webp` is used.

## Project Structure

```text
src/
  main.ts                  Main Phaser entry point
  game/
    assets/                Runtime asset manifest (assetManifest.ts)
    customers/             180-character roster, portrait manifest, order generator
    day/                   Clock, economy simulation, ledger, calendar, seasonal rooms
    garden/                Courtyard garden catalog & economics
    mypad/                 In-game tablet (achievements, daily goals, reviews)
    patience/              Customer patience engine & reactions
    prep/                  Fuchka & Doi Fuchka preparation mechanics & recipes
    scenes/                Phaser scenes (Boot, Preload, MainMenu, Restaurant)
    shop/                  Upgrades, kitchen equipment, helpers
    state/                 Game state, save storage (export/import), settings
    ui/                    Overlays, HUD, dialogue bubble, recipe book
    views/                 Counter, customer sprite, prep view, backdrop
  assets/
    images/                Source master28 sheets (FACE_001–045) & Task 017.6 base textures

public/assets/
  characters/portraits/    5,040 canonical WebP portraits (180 × 4 seasons × 7 expressions)
  environment/             Seasonal exteriors (4 × 4 times of day) & weather sprite atlases
  restaurant/seasonal/     Seasonal dining-room backgrounds used by the game
  restaurant/ (other)      Archived interior masters & Task 017 materials, not used at runtime
  backgrounds/             Courtyard garden background
  counter/, prep/, loading/, title/, dayend/, shop/, ui/
                           Runtime gameplay sprites and UI art

scripts/
  build_seasonal_backgrounds.py   Builds the seasonal room WebPs from the original JPGs
  build_counter_assets.py         Draws the counter, centrepieces and seasonal garlands
  generate-restaurant-masks.mjs   Generates surface masks from interior_shell_master.png
  extract_character_sheets.py     Extracts canonical character portraits & manifest
  sheet_overrides.json            Auditable portrait sheet reconciliation overrides
  Advanced_Real_ESRGAN_Upscaling_&_Batch_Processing.ipynb
                                  Colab GPU upscaling helper notebook

qa_output/                        Canonical visual baselines & Task 017.6 proof captures
docs/                             Maintenance reports (including REPOSITORY_CLEANUP_REPORT.md)
```

## Notes

- The Task 017 2.5D/3D renderer is archived on the remote branch `origin/archive/task-017-renderer`.
- All gameplay saves live in browser `localStorage` with JSON export/import in Settings.
- See `docs/REPOSITORY_CLEANUP_REPORT.md` for the full cleanup audit and measured storage metrics.