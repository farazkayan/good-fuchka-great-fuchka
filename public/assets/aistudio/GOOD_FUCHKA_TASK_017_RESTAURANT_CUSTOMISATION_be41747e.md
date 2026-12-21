# GOOD FUCHKA, GREAT FUCHKA
# TASK 017 — COMPLETE RESTAURANT CUSTOMISATION SYSTEM

**Task type:** Full-stack game feature implementation  
**Priority:** Major player-facing feature  
**Status:** Implement, integrate, test, diagnose, fix, and retest until all acceptance criteria pass.

---

## 0. Mission

Build a complete, polished, genuinely usable restaurant-decoration and customisation system for **Good Fuchka, Great Fuchka**.

The player must be able to enter a dedicated decorating experience, interact directly with the restaurant they are decorating, select real surfaces and individual object anchors, browse a collection of owned and unowned designs, preview designs at full in-game scale, purchase designs with the game's existing currency, equip owned designs, save their changes, and return to normal gameplay with the exact same restaurant appearance restored.

This is not a static decoration mock-up, a catalogue-only screen, or a collection of disconnected buttons. It must be a complete feature integrated into the existing game, using the supplied production artwork and the existing game architecture.

**You are responsible for the entire implementation and its verification.** Inspect the current project, plan the implementation, build it, run it, test every important path, inspect the actual rendered result, identify defects, fix them, and repeat the relevant tests. Continue until the acceptance criteria at the end of this document are met. Do not stop after the first successful build.

Do not ask the user to perform the testing for you. Do not claim a test passed unless you actually ran it and inspected the result.

---

# 1. REFERENCE IMAGES — HOW TO USE THEM

The user will attach two visual references with this task. Treat them as two different kinds of reference; do not confuse their purposes.

## Reference A — Decoration menu design reference

This is the user's chosen reference for the **decoration-menu presentation and visual design**.

Study its:
- Visual hierarchy.
- Panel composition.
- Category navigation.
- Item-card layout.
- Selected and equipped states.
- Price and ownership presentation.
- Spacing, typography, icon treatment and overall visual polish.
- How it balances a catalogue with the scene being decorated.

Use it as the main design direction for our decoration interface, adapting it to the existing game's art direction, UI conventions and available screen space.

Do not trace or blindly reproduce it. Build an original interface that feels native to Good Fuchka, Great Fuchka.

## Reference B — Good Pizza, Great Pizza live shop-customisation reference

This is a reference for the **in-game decorating experience and interaction model**.

Study how the restaurant remains visible while the player is in decoration mode, how the player understands which part of the shop is being changed, how decoration browsing relates to the live room, and how the player gets a useful view of the finished shop.

Use the interaction principles, not the exact copyrighted artwork, characters, logos, icons, wording, or pixel-for-pixel interface composition.

The objective is to learn from the clarity and satisfaction of a proven decorating experience while giving our game its own stronger contextual interaction model.

## Priority when references differ

1. The user's existing game and established visual identity are authoritative.
2. Reference A guides the decoration-menu design.
3. Reference B guides the live decorating interaction and overall room-preview experience.
4. This brief defines required functionality and technical acceptance criteria.

Do not reproduce Good Pizza, Great Pizza assets or branding. Create an original Good Fuchka experience.

---

# 2. RESEARCH-BASED DESIGN PRINCIPLES

Use these proven ideas as inspiration, not as a requirement to copy another game's implementation:

- Decoration collections should be organised into clear categories rather than one enormous undifferentiated list.
- The player should understand the difference between an item being owned, currently equipped, and merely being previewed.
- Purchased decorations should remain in the player's collection and should be easy to equip or unequip later.
- The player needs a useful view of the complete decorated restaurant, not only a tiny item thumbnail.
- Seasonal or themed arrangements are more enjoyable when players can preserve a preferred look and restore it quickly.
- The decorating UI must not become cramped on mobile. The room should remain the visual focus, and catalogue panels must adapt to the viewport.

The official Good Pizza, Great Pizza materials describe its shop customisation as a major part of the player's self-expression, with hundreds of decorations, in-game-currency purchases, and seasonal decoration releases. Community descriptions of the current decoration flow report category-based activation/deactivation, item previews, and saved layout presets. These are design observations, not instructions to clone the game's interface.

For this project, improve on the basic category catalogue model by allowing the player to tap the actual surface or object in their restaurant and open the relevant contextual catalogue immediately.

---

# 3. PROJECT CONTEXT AND NON-NEGOTIABLES

Repository: `farazkayan/good-fuchka-great-fuchka`  
Game: Good Fuchka, Great Fuchka  
Existing direction: original hand-painted 2D Bengali restaurant simulation set in a charming multicultural Western neighbourhood.  
Established art style: watercolor/gouache storybook illustration, warm natural light, fine imperfect outlines, restrained natural colours, carefully painted materials and a cosy independent-restaurant atmosphere.

The known project stack is Phaser 4, TypeScript, Vite and Bun. Verify the current repository and its package scripts before making implementation assumptions.

The current restaurant and its gameplay are already functional. Preserve the existing game rather than building a separate decoration demo.

## Non-negotiable constraints

- Do not replace or rewrite unrelated gameplay systems.
- Do not break customer behaviour, order flow, serving, prep interactions, economy, day progression, existing shop screens, or existing save data.
- Do not introduce a second currency.
- Do not introduce a parallel save system if the game already has a suitable persistence layer.
- Do not create a separate decorative room that differs from the real playable restaurant.
- Do not generate new artwork. Use the supplied 48 assets and existing project artwork.
- Do not redraw, flatten, resize destructively, recompress destructively, or overwrite the supplied master artwork.
- Do not invent coordinates, object anchors, masks, scene dimensions or UI entry points. Derive them from the actual source code and the actual artwork.
- Do not use batch-numbered folders or batch-specific item categories.
- Do not introduce unrelated gameplay or economy changes.
- Do not finish with a nonfunctional mock-up.

Before coding, inspect the repository, current rendering pipeline, existing shop/economy implementation, save system, UI conventions, scene dimensions, input architecture and test/build scripts. Follow existing patterns where they are sound.

---

# 4. THE APPROVED ART LIBRARY

All 48 imported restaurant assets have already been organised under:

`public/assets/restaurant/`

The measured machine-readable manifest is:

`public/assets/restaurant/asset-manifest.json`

This manifest is the authoritative source for asset paths, IDs, dimensions, formats, colour modes, transparency, bounding boxes, material properties, atlas metadata and cell definitions.

The asset collection has been verified on disk. The source masters must remain intact.

## 4.1 Library structure

The current library is organised by gameplay purpose:

- `architecture/` — approved interior shell, oak counter slab and glass overlay.
- `materials/walls/` — default cream plaster and four alternatives.
- `materials/flooring/` — default sage checkerboard and four alternatives.
- `materials/counters/` — four alternative counter finishes.
- `furniture/sets/`, `furniture/tables/`, `furniture/chairs/`, `furniture/benches/` — default furniture and alternatives.
- `lighting/ceiling/`, `lighting/wall/` — default pendant and alternative ceiling/wall lights.
- `plants/` — default monstera and four additional plants.
- `decorations/wall/`, `decorations/floor/`, `decorations/seasonal/` — default chalkboard, rug and seasonal garlands.
- `windows/` — four window treatments.
- `atlases/` — two 4×4, 16-item decorative atlases.

Use the actual manifest and directory contents. Do not assume the description above is a substitute for inspecting the files.

## 4.2 Important image facts already established

- The selected `interior_shell_master.png` is the **only approved shell**. It is 2720×1530 RGBA. The other shell candidate was deliberately deleted. Do not look for, recreate or restore another candidate.
- `counter_slab_oak_default.png` is a 2720×1530 RGBA, full-canvas aligned architectural layer. It is not simply a small isolated countertop texture. Inspect its alpha and bounding box before deciding exactly how to render it.
- `window_glass_sheen_overlay.png` is a 2720×1530 RGBA layer with real alpha. It is intended to add subtle reflections only; exterior scenery must remain visible through the windows.
- Wall, floor and counter alternatives are 2048×2048 RGB JPEG material textures. They are not transparent object sprites.
- Furniture, lights, plants, window treatments, garlands and single-object decorations are 1024×1024 RGBA PNGs unless the manifest says otherwise.
- Both decorative atlases are 1024×1024 RGBA, each arranged as a 4×4 grid of 16 objects.
- The first atlas has a small amount of cell-edge contact for two hanging items. Its exact per-cell `localBounds` and bleed data are recorded in the manifest. Respect that metadata when extracting/rendering atlas cells; do not crop blindly at cell edges.
- The second atlas has no cell-border contact according to the previous pixel analysis.
- The originals total approximately 128 MB. Avoid loading every full-resolution asset into active GPU memory at once.

## 4.3 Defaults and ownership

Identify all existing defaults from the manifest and actual files. The currently identified default pieces include:

- Cream plaster wall material.
- Sage checkerboard floor material.
- Oak counter slab/base layer.
- Default bistro furniture set.
- Terracotta pendant lamp.
- Monstera plant.
- Jute rug.
- Chalkboard menu.

The shell and glass overlay are structural presentation assets, not purchasable decorations.

All genuine default/equipped items must be available to a new player without payment and must not create an unfair initial purchase requirement. Alternative decorative designs should be purchasable with the existing in-game currency, unless an existing progression/ownership rule already defines them differently.

The full asset manifest should drive the catalogue. Avoid manually maintaining a second, drifting list of image paths.

---

# 5. CORE PLAYER EXPERIENCE

## 5.1 Entering decoration mode

Add a natural, clearly discoverable entry point using the existing game flow and UI. Inspect the current after-hours shop, store/upgrade interface, pause/menu flow and restaurant scene to choose the cleanest location.

Do not invent a second storefront or a detached decorating scene if the existing restaurant can be decorated in place.

Entering decoration mode should:

- Keep the real restaurant visible.
- Preserve the currently selected exterior/season/time environment.
- Pause or suspend relevant gameplay simulation safely so the day timer, customer patience, orders and economy do not advance while decorating.
- Prevent decoration clicks from triggering normal food-preparation or serving actions.
- Preserve the prior game state so exiting returns the player to exactly where they were.
- Provide an obvious way to exit.

If the game architecture does not permit decoration during an active service state, make the feature available from the safest existing idle/after-hours state. Never interrupt an in-progress order transaction or silently discard active gameplay state.

## 5.2 The restaurant remains the hero

The live, assembled restaurant must remain the central visual focus throughout decorating.

Do not cover most of the room with an oversized opaque catalogue. Use the supplied decoration-menu reference for the menu's visual direction, but adapt panel placement and size to keep the restaurant legible.

The player must be able to see the selected design applied to the actual restaurant at full scene scale before committing to it.

The default experience should feel like entering a calm decorating mode, not opening an unrelated settings form.

## 5.3 Direct contextual interaction

The central interaction model is:

1. Player enters decorating mode.
2. Interactive surfaces, objects and valid empty anchors are visually discoverable without clutter.
3. Player taps/clicks a surface or object in the actual restaurant.
4. The relevant contextual catalogue opens.
5. Player browses available designs for that surface/object type.
6. Player previews a design in the actual restaurant.
7. Player equips an owned design or buys and equips an unowned design.
8. Player saves changes or discards unsaved layout changes.

Examples:

- Tap a plaster wall region → open wall finishes.
- Tap the floor → open flooring.
- Tap the counter work surface → open counter finishes.
- Tap a table anchor/table → open table choices for that anchor.
- Tap a chair → open chair choices for that chair anchor.
- Tap a ceiling-light anchor or existing pendant → open ceiling-light choices.
- Tap a wall-sconce anchor → open wall-light choices.
- Tap a plant → open plant choices for that plant anchor.
- Tap an installed rug → open rug choices for that floor anchor.
- Tap an eligible wall mount → open wall decorations.
- Tap a tabletop mount → open tabletop decorations.
- Tap a storefront window treatment area → open curtains/blinds.
- Tap a beam/garland anchor → open seasonal decorations.

The exact clickable polygons, anchors and supported placements must be established from the actual shell, existing game scene and gameplay constraints. Do not use guessed coordinates from a previous planning document.

## 5.4 Contextual selection clarity

When the player taps a valid target:

- Show a restrained highlight around the selected surface/object/anchor.
- Make the active category obvious.
- Keep the selected anchor visually identifiable while browsing.
- Provide a clear close/back action.
- Do not leave every room object covered by persistent bright outlines or large floating labels.

For valid empty anchors, use a subtle affordance that appears only in decorating mode or when the corresponding category is active.

The UI must block click-through. A tap on a catalogue card or panel must never accidentally activate the restaurant underneath it.

---

# 6. CUSTOMISATION CATEGORIES AND EQUIPMENT MODEL

Implement the following categories using the current asset library.

## 6.1 Surface finishes — single active selection per surface type

- Walls.
- Flooring.
- Counter finish.

These are global surface selections, not separate furniture-style anchors.

### Walls

Use the default cream plaster and four alternative wall materials.

### Flooring

Use the default sage checkerboard and four alternative floor materials.

### Counter finish

Use the oak counter slab as the default architectural counter presentation. Alternative counter-finish textures should be mapped to the actual counter material region while preserving its geometry, shape, edges, shadowing and readable work surface. Do not draw a separate floating rectangle over the counter.

## 6.2 Furniture — independent object anchors

Support the available:

- Default bistro furniture set.
- Alternative tables.
- Alternative chairs.
- Upholstered window bench.

Furniture must be placed at deliberate anchors compatible with the actual room layout and existing game interactions.

Do not put chairs in the serving aisle, block the order/counter interaction area, cover doors, or place objects where customers or the player need to move.

A table and its chair positions must read as one coherent furniture arrangement. If the default bistro asset contains multiple furniture pieces in one image, treat it as a known compound/default set unless safe, clean separation is possible without altering the source master. Do not assume that a compound image is independently editable as separate sprites.

Alternative table and chair choices should be independently selectable wherever the existing layout and anchors permit.

## 6.3 Lighting — independent anchors

Support:

- Default terracotta pendant.
- Four ceiling pendant alternatives.
- Two wall-sconce alternatives.

There must be multiple ceiling and wall-light anchors where the architecture supports them. A lighting category must not be restricted to one global slot if several fixtures can naturally appear.

Preserve realistic scale and hanging length relative to the actual timber beams. Ensure the fixture does not collide with the customer/character layer or obscure important UI/scene details.

If the design includes a glow, implement it subtly and separately if needed. Do not turn the room into a bright, uniformly tinted scene.

## 6.4 Plants — independent floor/table anchors

Support:

- Default monstera.
- Kentia palm.
- Indoor olive tree.
- Rubber plant.
- Flowering hibiscus.
- Any plant objects contained in the atlas, if suitable.

Use different valid anchors based on plant size. Tall plants belong in clear floor locations; small plants may use a tabletop or wall/shelf anchor only if their scale and silhouette make sense.

Do not allow large plants to cover windows, the customer route, the counter, wall art or furniture interaction targets.

## 6.5 Floor decorations

Support the default jute rug and appropriate woven/textile objects from the atlases.

Provide multiple eligible rug/floor-decoration anchors only where there is actual usable floor space. Do not place rugs beneath customer standing positions or gameplay interaction hotspots.

## 6.6 Wall decorations

Support:

- Default chalkboard menu.
- Relevant objects from decoration atlas 01.

Wall decorations must attach to compatible plaster/wall mounting zones. Never place them over brick pillars, window openings, doors, timber beams or interactive areas unless the specific anchor is designed for that asset.

## 6.7 Tabletop decorations

Support suitable objects from decoration atlas 02, such as table ornaments, tabletop accessories, small plants and placemats.

Tabletop items must be attached to a table's own anchors. They must follow the selected table's position, scale, depth and visibility. They should never float independently if the table changes position or design.

Prevent clutter: define a sensible per-table capacity and spacing rules so objects do not overlap, hide one another or obscure the usable table surface.

## 6.8 Window treatments

Support all four window assets:

- Lace café curtains.
- Sage linen curtains.
- Terracotta gingham café curtains.
- Bamboo Roman blind.

The selected shell has actual transparent window/door openings. Window treatments must be placed on top of the correct glass regions without replacing the glass or baking in an exterior scene.

Create anchors for the actual window bays, derived from the selected shell. Ensure the treatments are scaled to their specific window openings, not stretched across unrelated bays. If one design is a paired curtain set, preserve its natural symmetry and opening.

The exterior must remain visible through any uncovered area. Do not place curtains or blinds over window frames in a way that makes the architecture look pasted over or misaligned.

## 6.9 Seasonal decorations

Support the four seasonal garlands:

- Spring blossom.
- Summer citrus and herb.
- Autumn wheat and foliage.
- Winter evergreen and berry.

Provide suitable beam/window-top mounting anchors. Seasonal items must be independently equipable and removable. Their placement must not obscure windows, lighting fixtures, the door, customer heads/speech bubbles, or important gameplay content.

## 6.10 Decoration atlases

Use the authoritative atlas cell information in `asset-manifest.json`.

- Atlas 01: 16 wall/hanging decoration items.
- Atlas 02: 16 tabletop/textile decoration items.

Expose individual cells as catalogue items, not as one unselectable atlas image.

Use manifest item keys/labels, grid coordinates and local bounds. Account for the known small top-edge contact of two atlas-01 items when extracting or displaying the cell. Do not accidentally clip their hanging cords. Keep the original atlas files untouched.

---

# 7. INTERIOR COMPOSITING — THE CRITICAL ART/ENGINEERING TASK

The selected shell is 2720×1530 RGBA and contains transparent door/window cutouts. However, the side walls, plaster, brick, timber and floor are already painted into the shell.

Therefore, **putting new wall/floor materials behind the complete shell will not work**. They would be hidden by the baked-in surfaces.

Do not use a crude opaque rectangle or a large overlay that covers the architecture.

## 7.1 Build an accurate layer/mask strategy

Inspect the actual source images at native resolution and derive the required geometry from the pixels and visual structure.

Create precise masks or vector/polygon definitions for at least:

- Replaceable plaster-wall regions.
- Replaceable floor region(s).
- Counter finish region(s), if the counter is to be recoloured/retextured.
- Window and door opening regions (for exterior composition and treatment clipping, as appropriate).
- Any further surface region needed by the actual layout.

Store these implementation masks/data in a sensible project location. Do not alter the 48 source masters.

The wall mask must exclude:
- Brick pillars.
- Timber beams and framing.
- Window/door frames and mullions.
- Baseboards and trim.
- Other architectural details that are meant to remain permanent.

The floor mask must exclude:
- Wall/baseboard areas.
- Counter and furniture where appropriate.
- Permanent architecture and foreground elements.

The counter finish mask must preserve the shape, silhouette, edge bevels, structural shading and foreground separation of the supplied full-canvas counter slab.

Use antialiased edges and a controlled small feather only where it improves the result. Do not create halos, leaks or blurred structural edges.

## 7.2 Preserve the original painted character

When replacing a surface, preserve the natural lighting, shading, highlights and dimensional clues of the existing illustration wherever possible.

Choose the correct method based on the actual art:
- a masked texture overlay,
- luminance/shading preservation,
- multiply/soft-light blending,
- a carefully extracted surface layer,
- or a combination of these.

Do not blindly apply a blend mode without checking the result. The new material must be clearly recognisable while the room still looks like one coherent hand-painted illustration.

Test all wall, floor and counter options in the actual assembled room. Inspect at the normal gameplay scale, not only zoomed-in source resolution.

## 7.3 Window/exterior composition

Render the correct existing Maple Row exterior/environment artwork behind the transparent openings of the selected interior shell.

Use the game's existing environment selection logic so season, time-of-day and weather continue to behave consistently with the rest of the game.

Do not hardcode a single static exterior plate if the current game already has 16 exterior background variations and a resolver for them.

The outside environment must be visible only through the intended windows/door openings. Do not paint the exterior into a new shell and do not cover the window frame architecture.

The corrected `window_glass_sheen_overlay.png` should sit above the window view with its subtle highlights, without hiding or tinting the street.

Test at least:
- A representative spring/daylight exterior.
- A visibly different time/season/weather exterior if the current environment system supports it.

Verify that the same restaurant remains geographically consistent as the exterior variant changes.

## 7.4 Render order

Inspect the actual Phaser scene architecture and establish a deliberate render order. The likely conceptual structure is:

1. Exterior/environment background behind the window openings.
2. Interior base architecture and surface presentation.
3. Masked wall/floor/counter material treatments.
4. Permanent structural foreground details (timber, brick, frames, trim), either retained in the shell or separated safely where necessary.
5. Floor-level decorations and rugs.
6. Furniture and plants with proper depth ordering.
7. Tabletop and wall decorations.
8. Window treatments.
9. Lighting fixtures and subtle light effects at their appropriate depth.
10. Glass reflections and any required foreground architectural layer.

This is a conceptual guide, not a rigid draw-order command. Determine the correct final compositing order from the actual image and scene. Avoid drawing every decoration in one flat layer.

---

# 8. ANCHOR AND PLACEMENT ARCHITECTURE

Build a data-driven anchor system rather than scattering ad hoc pixel coordinates throughout scene code.

Each anchor should have a stable ID and enough metadata to place an object consistently. A useful model may include:

- `id`
- `category`
- `allowedItemTypes` or compatible item IDs
- scene position (prefer normalized or source-image coordinates with one reliable transform)
- scale/fit rules
- rotation where appropriate
- depth/render-order group
- anchor surface or region
- placement capacity
- attached/parent anchor, if applicable
- gameplay-clearance metadata
- visibility/interactivity metadata

Use the coordinate system actually used by the game. Derive conversions from the selected 2720×1530 source shell to the game's logical canvas/device scale. Avoid maintaining competing hardcoded scale multipliers.

## 8.1 Anchor classes

At minimum, plan and implement appropriate anchors for:

- Global wall surface.
- Global floor surface.
- Counter finish surface.
- Table positions.
- Chair positions associated with tables.
- Bench positions.
- Multiple ceiling-light points.
- Multiple wall-sconce mounting points.
- Multiple plant floor locations.
- Rug/floor-decoration locations.
- Wall-decoration mounting points.
- Tabletop-decoration locations parented to tables.
- Window-treatment anchors per real window bay.
- Seasonal-garland mounting points.

The final anchor count and exact placements must reflect the actual architecture and existing gameplay layout. Do not force an item into an implausible place just to support every theoretical anchor.

## 8.2 Placement rules

- A purchased design is an unlock, not a consumable stock item, unless an existing project system explicitly uses quantities.
- An owned item may be used at multiple compatible anchors where the design and available space make sense.
- One anchor must not accept incompatible types.
- Tables and their tabletop decorations must remain linked.
- Wall items must remain on wall mounts.
- Plants must not cover customer routes or key interaction zones.
- Ceiling fixtures must not overlap character faces or customer speech bubbles in a distracting way.
- Window treatments must fit the exact window bay.
- Rugs must not cover navigation/interaction hotspots.

Use restrained selection highlights and placement feedback. Do not use the placement UI to invent a freeform drag-everything editor if fixed anchors give a more natural, reliable result. If drag-and-drop is implemented, restrict it to compatible anchors and provide a clear snap/invalid-placement state.

## 8.3 Depth and occlusion

Decorations must appear to belong in the room.

For example:
- A floor plant may sit in front of a wall but behind the foreground counter if its location is farther back.
- A tabletop decoration must render on the table, not behind its surface.
- A rug must appear on the floor and behind furniture legs where visually appropriate.
- Wall decorations must appear attached to the wall, not floating in front of characters.
- Furniture depth must remain consistent with the game's current customer/player layering.

Use the current Phaser depth/container architecture rather than an unrelated z-index system.

---

# 9. CATALOGUE, OWNERSHIP, PREVIEW AND PURCHASE

## 9.1 Catalogue

Provide a clear catalogue for each contextual category.

Every item entry should be driven by stable catalogue metadata and the asset manifest. It should expose:
- Item ID.
- Display name.
- Category/subcategory.
- Preview image/texture.
- Price using the existing in-game currency.
- Ownership state.
- Equipped state for the current anchor/layout.
- Compatibility/anchor information.
- Optional short description where useful.

Do not expose raw filenames as player-facing names.

The catalogue must support scrolling, touch and desktop input, and should not reflow the entire room every time a card is selected.

## 9.2 State distinctions

The UI must clearly distinguish:

- **Owned:** permanently unlocked in the player's collection.
- **Equipped:** currently assigned to one or more compatible anchor(s), or selected for a global surface.
- **Previewing:** temporarily shown in the room but not yet committed.
- **Unowned:** available for purchase.
- **Default:** available without payment and usable as a reset choice.

Do not make the player guess which state an item is in.

## 9.3 Preview behaviour

Preview must work at full in-game scale in the actual restaurant.

For an unowned item:
- Selecting Preview temporarily applies it to the current selected surface/anchor.
- It must not spend currency.
- It must not grant ownership.
- It must not modify the saved layout.
- The player can apply another preview, return to the previous appearance, or cancel.

For an owned item:
- The player can preview it before committing the equipped-state change.
- The UI should distinguish Preview from Equip.

Provide clear actions such as:
- `Preview`
- `Buy & Equip`
- `Equip`
- `Equipped`
- `Revert Preview`
- `Reset to Default`

Use wording that fits the reference menu and existing game voice. Do not display contradictory actions simultaneously.

## 9.4 Purchase transaction

Purchases must use the **existing game currency and economy**.

Before implementing prices, inspect the current economy and the completed Task 016 balancing work. Price the decoration catalogue in a way that makes sense against actual earnings and existing upgrade prices.

Do not create a new currency or monetisation model.

Requirements:
- Unowned items display a clear price.
- Purchase is disabled or explains the shortfall when the player cannot afford it.
- Confirming `Buy & Equip` deducts currency exactly once.
- Successful purchase adds the item to permanent ownership.
- The item is then equipped in the current draft layout.
- A failed/insufficient-funds purchase changes nothing.
- Rapid repeated clicks/taps cannot double-charge.
- State remains correct after reload.
- Reopening the catalogue shows the purchased item as owned.

Ownership and currency transactions must be persisted reliably. Equipping is a separate state change from ownership.

Important transaction rule: if the player purchases an item and later discards unsaved layout edits, the purchase remains owned and the currency remains spent. Discarding layout changes must never silently refund or delete a confirmed purchase. The purchased item simply returns to the owned-but-not-equipped state unless the final layout was saved with it equipped.

## 9.5 Equip and unequip

- Owned items can be equipped without repurchasing.
- Changing a selection must replace the selected anchor's current item rather than duplicate it unintentionally.
- Unequip should return the anchor to its default/empty state where appropriate.
- Global surfaces should have exactly one active finish at a time.
- Replacing a table/chair/light at one anchor must not unexpectedly change every other anchor unless the design is explicitly a global style choice.
- The same owned design may be used at multiple compatible anchors if the anchor system permits it.

---

# 10. SAVE, DISCARD AND RESTORE

## 10.1 Draft changes

Maintain a clear separation between:
- Persisted ownership/currency.
- The last saved restaurant layout.
- The current unsaved layout draft.
- Temporary previews.

The player must be able to experiment without corrupting the saved restaurant.

## 10.2 Save Changes

Provide a clearly visible primary action to commit the current equipped layout.

When saved:
- Persist global surface selections.
- Persist each anchor's equipped item ID and placement settings.
- Persist the selected layout preset if relevant.
- Exit preview state.
- Show a restrained confirmation.
- Restore the same appearance after restarting the game.

## 10.3 Discard / Cancel

If the player exits with unsaved layout changes, ask whether to:
- Continue decorating.
- Discard layout changes.
- Save changes.

Do not silently throw away changes.

Do not let a temporary preview accidentally become a persisted equip.

## 10.4 Versioned save migration

Integrate with the existing save-data architecture.

- Use stable IDs, not display names or array indexes, for persistence.
- Add a versioned migration for the decoration state.
- Existing players should receive the correct default owned/equipped configuration.
- A missing or unknown asset ID must fall back safely to a valid default without corrupting the rest of the save.
- Migrations must be idempotent.
- Preserve all existing save data and currency.
- Do not reset the player's game progress.

## 10.5 Restaurant layout presets

Implement **three named restaurant-layout preset slots** if this can be integrated cleanly with the existing save architecture (this is part of the requested Task 17 experience, not a separate future idea).

Purpose: let players preserve different appearances, for example a regular cosy look and a seasonal look, and switch between them without manually re-equipping every item.

Requirements:
- Three slots, each with a user-editable name.
- A slot stores only layout/equipped/anchor state, not ownership or currency.
- The player's owned collection remains shared across all layouts.
- Save/overwrite the current draft into a selected slot.
- Apply a saved layout using only currently owned items.
- If a saved layout refers to an unowned/missing asset, resolve safely and clearly rather than crashing.
- Switching layouts must not charge currency.
- The active layout must persist across reloads.
- Confirm before overwriting an existing named layout.
- Make it easy to identify which layout is active.

If the current save architecture creates a serious compatibility problem, implement the cleanest versioned solution rather than skipping presets without investigation. Explain any genuine blocker in the final report.

---

# 11. UI AND EXPERIENCE QUALITY

This system should feel like a finished game feature, not a debug editor.

## 11.1 Visual composition

- Keep the restaurant scene visible and dominant.
- Use Reference A for the catalogue/menu's visual direction.
- Use Reference B for live room interaction and contextual decorating inspiration.
- Match the existing Good Fuchka, Great Fuchka UI and artwork.
- Use natural transitions, subtle feedback and clear hierarchy.
- Do not introduce generic enterprise-dashboard styling.
- Do not overwhelm the scene with permanent grids, debug coordinates or large category labels.
- Ensure the art remains the hero.

## 11.2 Desktop

Use the available viewport intelligently.

A contextual panel may sit to one side or in another layout suggested by Reference A, but must not hide important restaurant features. Maintain a sensible minimum scene area and readable catalogue cards.

## 11.3 Mobile-first responsive behaviour

The game receives predominantly mobile traffic. Design and test mobile as a first-class target.

On narrow screens:
- Keep the restaurant recognisable and usable.
- Use a compact collapsible bottom sheet, side drawer, or equivalent layout that fits the existing UI style.
- Avoid a full-screen opaque panel that hides the entire room unless the user explicitly opens a dedicated detailed view.
- Keep selected item, price and primary action easy to reach.
- Ensure catalogue scrolling does not scroll or move the game scene.
- Provide comfortable touch targets.
- Prevent clipping, overlapping and tiny text.
- Ensure the player can close the panel without losing state.

Test actual touch input where tools permit, not only mouse clicks on a narrow viewport.

## 11.4 Input, focus and feedback

- Mouse and touch must both work.
- Use existing keyboard/controller conventions where supported.
- Escape/back closes the active contextual panel or exits the mode with the unsaved-changes safeguard.
- No input should leak through UI panels to the Phaser scene.
- Selected surface/anchor state must be clear.
- Disabled purchase buttons must explain why they are unavailable.
- Use subtle transitions and click/selection feedback consistent with the game.
- Avoid noisy animations that interfere with decorating.

## 11.5 Natural placements

Use visual judgement. An item that technically fits an anchor may still look wrong.

Inspect every supported asset at its final scene scale. Correct its scale, offsets, origin, depth and permitted rotation using anchor metadata. Make sure:
- Furniture has believable floor contact.
- Tables and chairs look like a coherent set.
- Plants sit on the floor or surface rather than floating.
- Rugs lie flat and do not obscure gameplay areas.
- Wall art is mounted at a believable height.
- Window treatments fit their openings.
- Garlands follow the room's architectural lines.
- Lamps hang naturally from beams and wall sconces appear mounted.
- Tabletop decorations actually rest on tabletops.

Do not stretch every image to fill an anchor. Preserve aspect ratio and natural object proportions.

---

# 12. PERFORMANCE AND ASSET LOADING

The master asset collection is approximately 128 MB. Do not load every full-resolution source into active scene/GPU memory at startup.

Implement sensible loading:
- Load structural room assets and currently equipped items when entering the restaurant.
- Load catalogue thumbnails or item textures when their category is opened.
- Cache recently used assets.
- Avoid repeated decode/reload loops while browsing.
- Release unnecessary temporary preview textures when appropriate.
- Reuse existing texture-cache and asset-loader conventions.
- Avoid creating multiple duplicate Phaser textures for the same path.

If runtime derivatives are required (for example smaller catalogue thumbnails or WebP display variants), generate them as **separate derived files** with clear naming and update references/manifest metadata. Never overwrite or degrade the original master artwork. Check visual quality and actual performance before adding a conversion pipeline.

Use `asset-manifest.json` as the source of truth. Fail gracefully if one optional decoration fails to load; the entire shop must not crash because one catalogue thumbnail is missing.

---

# 13. TESTING — BUILD, PLAY, INSPECT, FIX, REPEAT

This section is mandatory. Passing a compiler is not enough.

You must test the feature in the running game, inspect the result, fix issues and repeat the tests.

## 13.1 Baseline before modification

Before implementation:
- Run the existing test suite.
- Run the configured TypeScript check.
- Run lint.
- Run the production build.
- Record current results.
- Confirm the current game starts and the existing restaurant/gameplay works.

Use the actual commands defined in the repository. Do not invent script names.

## 13.2 Visual integration tests

Build the assembled room and inspect real screenshots from the running game.

At minimum verify:

1. The selected shell renders at the correct size and aspect ratio.
2. One of the existing Maple Row exteriors is correctly visible through every intended window and door cutout.
3. The exterior is not visible outside the openings.
4. The glass sheen layer is subtle and does not obscure the street.
5. The counter slab aligns with its intended location.
6. Default furniture is grounded, scaled correctly and does not block gameplay zones.
7. Default plant, rug and chalkboard placements look natural.
8. All wall/floor/counter masks line up precisely.
9. No material leaks over brick, beams, frames, trim or transparent cutouts.
10. At least two substantially different combinations of wall/floor/counter materials are visually convincing.
11. At least one window treatment, plant, light, rug and atlas decoration look correct in their final anchors.
12. The restaurant still looks cohesive at normal gameplay scale.

Inspect screenshots at desktop and mobile viewports. Do not rely exclusively on thumbnail previews or image montages.

## 13.3 Functional acceptance tests

Test every one of the following paths:

### Entry/exit
- Enter decoration mode from the intended existing UI entry point.
- Confirm the game enters the correct state.
- Confirm day/customer/order simulation does not advance while decorating.
- Exit without changes.
- Re-enter and confirm the saved room is unchanged.
- Confirm no normal gameplay action is triggered by decoration clicks.

### Contextual selection
- Tap/click a wall surface and verify wall category opens.
- Tap/click the floor and verify flooring opens.
- Tap/click the counter and verify counter finish opens.
- Tap/click each furniture/light/plant/window/decor type and verify the relevant category and anchor are selected.
- Tap a valid empty anchor and verify it offers the correct placement category.
- Verify invalid areas do not open the wrong category.
- Verify catalogue clicks never leak into the game scene.

### Catalogue
- Navigate all categories.
- Scroll all item collections.
- Verify each item uses the right preview and name.
- Verify all manifest-driven items are discoverable in the correct category.
- Verify atlas cells resolve to the correct item and do not clip hanging cords or borders.
- Verify default items are marked correctly.

### Preview
- Preview an unowned item.
- Verify it appears in the actual room at full scale.
- Verify no currency is deducted.
- Preview another item.
- Revert preview.
- Verify the previous draft/saved appearance is restored correctly.
- Close the catalogue and confirm preview state does not accidentally persist.

### Purchase and ownership
- Buy an affordable item.
- Verify currency decreases exactly once by the correct amount.
- Verify ownership persists after reload.
- Verify item becomes owned and can be equipped again without a second purchase.
- Attempt to buy an item without sufficient funds.
- Verify no currency or ownership state changes.
- Rapidly click/tap the purchase button and confirm no duplicate charges.
- Verify a purchased item remains owned when unsaved equip changes are discarded.

### Equip and anchors
- Equip owned wall, floor and counter finishes.
- Equip each supported furniture category at its intended anchor.
- Equip ceiling and wall lights.
- Equip multiple plants/decorations where permitted.
- Equip window treatments at the correct window anchors.
- Equip seasonal garlands.
- Replace an equipped object and verify the old item is removed from that anchor.
- Verify other independent anchors remain unchanged.
- Verify tabletop decorations stay attached to their parent tables.
- Verify no object overlaps protected gameplay zones.

### Save and discard
- Make multiple unsaved changes.
- Save.
- Reload the game.
- Verify the exact restaurant appearance persists.
- Make different changes and discard them.
- Verify the previously saved layout returns.
- Verify purchase ownership remains intact after discard.
- Verify defaults can be restored.

### Layout presets
- Save three distinct layouts with different names.
- Overwrite a layout after confirmation.
- Apply a different layout.
- Verify layout appearance switches correctly.
- Verify ownership/currency is not changed when switching.
- Verify all layout presets persist after reload.
- Verify a missing/invalid saved item resolves safely.

### Regression
- Start and complete a normal game day.
- Serve customers and complete normal order interactions.
- Verify prep tools, dragging and other existing interactions still work.
- Verify customer movement/standing/serving areas remain available.
- Verify after-hours/shop/upgrade systems still work.
- Verify existing currency, progression and save data remain correct.
- Verify normal exterior/time/season changes still work.

## 13.4 Responsive tests

Use actual browser/device tooling available in the environment. At minimum inspect:
- A common narrow mobile viewport (approximately 360–390 CSS px wide).
- A larger mobile viewport.
- A tablet viewport.
- The normal desktop game viewport.

Check:
- No clipped category tabs.
- No inaccessible purchase/save buttons.
- No panels obscuring the entire room.
- No tiny tap targets.
- No scroll conflicts between the game scene and catalogue.
- No broken aspect ratios or stretched art.
- No horizontal overflow.

If touch emulation is available, test it.

## 13.5 Automated tests

Add or extend tests appropriate to the current project architecture. At minimum test:
- Decoration save-state schema and migration.
- Ownership/equipped separation.
- Purchase transaction correctness and insufficient funds.
- Duplicate-purchase protection.
- Preview isolation from persisted state.
- Anchor compatibility and capacity constraints.
- Layout preset save/apply/overwrite.
- Missing asset fallback.

Use the repository's existing test conventions. Do not create an unrelated testing framework if one already exists.

## 13.6 Mandatory repair loop

For each defect found:

1. Record the exact failure and how it was observed.
2. Identify the underlying cause.
3. Fix the underlying cause rather than hiding the symptom.
4. Rerun the failed test.
5. Rerun related regression tests.
6. Reinspect the affected visual result.
7. Continue until the test passes without introducing another issue.

After major phases, rerun build, TypeScript, lint and relevant tests. At the end, run the full project validation again.

Do not stop just because the feature compiles.

Do not claim that visual testing was completed if you did not run the application and inspect screenshots.

If a particular test cannot be performed due to a tool/environment limitation, state exactly what was unavailable and perform the strongest alternative test possible. Do not fabricate a pass.

---

# 14. IMPLEMENTATION ORDER

Work in dependency order. You may adjust the order if repository inspection reveals a better dependency graph, but do not skip required capabilities.

## Phase A — Preflight and technical design

- Inspect the actual repository and build/test scripts.
- Inspect current game state flow, restaurant scene composition, economy, save persistence and shop UI.
- Read and validate `public/assets/restaurant/asset-manifest.json`.
- Build a complete typed inventory from the manifest.
- Establish scene coordinate transforms and the selected shell's actual pixel geometry.
- Identify the correct decoration-mode entry point.
- Record the baseline build/test results.

## Phase B — Assembled default restaurant and rendering

- Compose the selected exterior behind the shell's transparent openings.
- Integrate the selected shell, glass overlay and full-canvas oak counter layer.
- Establish a clean depth/layer structure.
- Position default furniture and other default decorations.
- Verify the scene against the user's supplied live-shop reference.
- Build accurate wall, floor and counter masks.
- Apply at least one alternative surface of each supported type and inspect.
- Fix compositing issues before proceeding.

## Phase C — Anchor and placement foundation

- Implement typed anchor definitions and stable IDs.
- Derive actual positions from the shell and gameplay scene.
- Add depth/occlusion rules.
- Add compatibility checks and capacity constraints.
- Verify default objects and all available object types can be represented by the anchor model.

## Phase D — Catalogue and contextual interaction

- Implement decoration mode state and pause/suspension behaviour.
- Implement surface/object hit areas.
- Implement contextual category panels.
- Implement catalogue navigation, scrolling and selection.
- Implement mobile/desktop-responsive presentation.
- Ensure game-scene and UI inputs never conflict.

## Phase E — Preview, ownership, purchase and equip

- Implement preview drafts.
- Implement owned/unowned/equipped/default states.
- Integrate the existing economy and pricing conventions.
- Implement atomic Buy & Equip transactions.
- Implement equip/unequip and anchor placement.
- Implement revert/reset behaviour.

## Phase F — Persistence and presets

- Extend the current save schema with safe versioned migration.
- Persist ownership and currency transactions.
- Persist the saved equipped layout.
- Implement unsaved-change handling.
- Implement three named layout presets.
- Verify save/reload and fallback behaviour.

## Phase G — Complete catalogue coverage and polish

- Wire every eligible asset in the manifest.
- Wire both atlases by individual cell metadata.
- Validate every category and placement type.
- Polish transitions, item cards, selected states, prices, feedback and loading states.
- Improve mobile fit and usability.
- Optimise texture loading and caching.

## Phase H — Full test/repair cycle

- Run every test in Section 13.
- Inspect actual game screenshots.
- Fix defects.
- Repeat failed and affected regression tests.
- Run final full validation.
- Produce the report in Section 16.

---

# 15. VISUAL ACCEPTANCE STANDARD

This feature must feel like a natural extension of the existing Good Fuchka restaurant, not a technical overlay placed on top of it.

A successful result should have these qualities:

- The restaurant remains recognisably the same place across all customisation combinations.
- The exterior is visible through its windows and changes with the existing environment system.
- Walls, floor and counter materials fit the architecture exactly.
- Brick, beams, frames, counter geometry and other structural artwork remain intact.
- Objects look grounded, mounted or attached to the correct surfaces.
- Furniture looks proportionate and leaves gameplay space.
- Lamps hang naturally.
- Plants and decorations add warmth without clutter.
- Window treatments frame rather than hide the outside world.
- Seasonal garlands complement rather than overwhelm the room.
- Catalogue panels feel designed for this game and follow Reference A.
- The actual room is the live preview and follows the interaction principles in Reference B.
- The UI is comfortable on a phone and attractive on desktop.
- Every control gives clear, correct feedback.
- Previewing, buying, equipping, saving and switching layouts are reliable.

Avoid visual shortcuts: no floating objects, incorrect perspective, unexplained dark masks, oversized props, furniture clipping, overlapping anchors, opaque windows, heavy outlines or catalogue panels that hide the restaurant.

---

# 16. FINAL COMPLETION REPORT

When finished, provide a concise but evidence-based report containing:

1. **Implementation summary** — what was actually built.
2. **Changed files** — key source files, data files, masks and UI modules.
3. **Asset coverage** — how many of the 48 imported assets are integrated and which, if any, are intentionally not directly equippable (for example structural shell layers).
4. **Rendering** — final exterior/shell/material/counter compositing approach.
5. **Masks** — where wall/floor/counter surface masks live and how they are generated/used.
6. **Anchors** — implemented anchor categories and how their positions/depth are represented.
7. **Catalogue** — categories and item counts.
8. **Economy** — how the existing currency and price logic were integrated.
9. **Persistence** — migration/schema and the three layout presets.
10. **Responsive UI** — viewports tested and any remaining limitations.
11. **Tests actually run** — exact commands and results for tests, TypeScript, lint and production build.
12. **Visual verification** — screenshots or specific running-game states inspected.
13. **Defects found and fixed** — meaningful issues and their fixes.
14. **Remaining issues** — only genuine outstanding limitations, not vague disclaimers.

Clearly separate verified results from anything that could not be tested.

---

# 17. DEFINITION OF DONE

Task 017 is complete only when all of the following are true:

- [ ] Decoration mode is accessible through a natural existing game entry point.
- [ ] The actual restaurant remains visible and interactive in decorating mode.
- [ ] Game simulation is safely paused/suspended while decorating.
- [ ] The selected interior shell and correct exterior background are composited properly.
- [ ] The glass sheen overlay works without obscuring the exterior.
- [ ] Wall, floor and counter materials can be changed with clean, accurate masks.
- [ ] Every supported category is discoverable through contextual surface/object interaction.
- [ ] All intended assets are available in the correct catalogue categories.
- [ ] Atlas objects are independently selectable with correct cell bounds.
- [ ] Furniture, lighting, plants, rugs, wall/tabletop decorations, window treatments and seasonal decorations use appropriate independent anchors.
- [ ] Placements look natural and do not obstruct gameplay.
- [ ] Owned, unowned, equipped and preview states are distinct and correct.
- [ ] Full-scale preview works without charging or saving.
- [ ] Purchase transactions use existing currency and cannot double-charge.
- [ ] Owned items remain owned independently of equipped state.
- [ ] Save, discard and reset behaviours work reliably.
- [ ] Three named layout presets can be saved, overwritten and applied.
- [ ] All decoration state persists across reloads and migrations preserve existing game saves.
- [ ] Desktop and mobile layouts are polished and functional.
- [ ] Existing gameplay and economy pass regression tests.
- [ ] Actual running-game visual tests have been performed and inspected.
- [ ] All discovered defects have been fixed and relevant tests rerun.
- [ ] Final TypeScript, lint, test and production-build checks pass.

**Do not mark Task 017 complete if any core acceptance criterion is missing.**

The finished feature should give players a satisfying reason to make the restaurant their own: they can tap the room itself, experiment freely, collect designs, create different atmospheres, save their favourite looks and return to serving customers without losing anything.

---

# RESEARCH REFERENCES

The following sources informed the interaction principles. The user's supplied screenshots remain the primary visual references for this implementation.

1. TapBlaze official press kit — describes Good Pizza, Great Pizza's personalised 2D restaurant experience, large decoration collection, in-game currency purchases and seasonal decoration releases:  
   https://www.goodpizzagreatpizza.com/press/

2. Game Developer interview with TapBlaze — discusses player self-expression and the importance of the customisable shop to the game's charm:  
   https://www.gamedeveloper.com/design/good-pizza-great-pizza-would-not-exist-if-not-for-costco

3. Good Pizza, Great Pizza community discussion — describes the Store → Decoration category flow and activation/deactivation of purchased decorations:  
   https://www.reddit.com/r/GoodPizzaGreatPizza/comments/1rf2t1m/this_seems_like_a_silly_question_but_is_there_a/

4. Good Pizza, Great Pizza community discussion — describes item preview and in-shop viewing/preview behaviour, and highlights the need to see combinations before committing:  
   https://www.reddit.com/r/GoodPizzaGreatPizza/comments/19bye12/i_wish_there_was_an_edit_mode_for_pizzeria_decor/

5. Good Pizza, Great Pizza community discussion — reports the newer named/saved restaurant-layout feature and its use for preserving different decoration looks:  
   https://www.reddit.com/r/GoodPizzaGreatPizza/comments/1twh1go/guyss_new_update_i_guess_looking_at_us_keep/

6. Good Pizza, Great Pizza community discussion — reports the Layout tab in the shop's decoration flow:  
   https://www.reddit.com/r/GoodPizzaGreatPizza/comments/1xzkef5/where_are_the_saved_layouts_in_the_new_update/

7. Good Pizza, Great Pizza Steam announcements — examples of persistent unlocked decorations, seasonal item collections and large decoration drops:  
   https://steamcommunity.com/app/770810/announcements/

**Important:** Community observations may vary by platform and game version. They are used only to identify useful interaction patterns. Do not assume every reported Good Pizza feature is available on every platform. Follow the actual attached references and this project's requirements.
