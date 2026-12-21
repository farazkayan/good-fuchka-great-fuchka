# Repository Cleanup Report — Good Fuchka, Great Fuchka

## 1. Environment & Git Note

- **Git metadata:** This container workspace does not include a `.git` directory, so a cleanup branch could not be created and Git commit/history inspection or rewriting was not performed. All deletions were verified against runtime code, manifests, scripts, and content hashes before removal.
- **Future Git history note:** Deleting files from the working tree does not purge historical blobs from Git history on GitHub. If repo clone size matters later, consider a separate coordinated history audit (not performed here).
- **Verification scope:** All automated tests, builds, asset manifests, and headless Chromium boot/network checks ran cleanly. Container Chromium uses SwiftShader software WebGL; physical mobile hardware profiling remains separate.

## 2. Final Measured Metrics (Before vs. After)

| Metric | Before | After | Delta |
| :--- | ---: | ---: | ---: |
| Working-tree files (excl. `node_modules`, `dist`, `.aistudio`, `.playwright-cli`) | `5,664` | `5,448` | **`-216`** (`217` deleted, `+1` doc report added) |
| Image files (excl. `node_modules`, `dist`, `.aistudio`, `.playwright-cli`) | `5,510` | `5,297` | **`-213`** |
| `public/` directory | `630,506,794 B` (601.30 MiB) | `586,145,875 B` (558.99 MiB) | **`-44,360,919 B` (-42.31 MiB)** |
| `src/` directory | `95,339,882 B` (90.92 MiB) | `44,796,792 B` (42.72 MiB) | **`-50,543,090 B` (-48.20 MiB)** |
| `qa_output/` directory | `95,293,227 B` (90.88 MiB) | `20,311,433 B` (19.37 MiB) | **`-74,981,794 B` (-71.51 MiB)** |
| `scripts/` directory | `95,891 B` | `139,349 B` | `+43,458 B` (moved Colab notebook from root) |
| Production build (`dist/`) | `638,594,362 B` (609.01 MiB) | `589,047,585 B` (561.76 MiB) | **`-49,546,777 B` (-47.25 MiB)** |
| `node_modules/` (after removing `@resvg/resvg-js`) | `237,585,946 B` (226.58 MiB) | `233,157,041 B` (222.36 MiB) | **`-4,428,905 B` (-4.22 MiB)** |
| **Total files deleted (content bytes)** | — | **`217 files`** | **`-169,881,343 B (-162.01 MiB)`** |

*Note: Moving `Advanced_Real_ESRGAN_Upscaling_&_Batch_Processing.ipynb` from root to `scripts/` shifted 43,438 B without deleting it. Exact `du -sb` directory totals reflect small filesystem/metadata rounding.*

## 3. Deleted Code (1 file, 5,899 B)

| Path | Size | Reason |
| :--- | ---: | :--- |
| `src/game/ui/ActionButton.ts` | 5,899 B | Zero imports anywhere in repo; overlays implement their own button builders. |

## 4. Removed Dependencies

| Package | Section | Lockfile | Reason |
| :--- | :--- | :--- | :--- |
| `@resvg/resvg-js` (`^2.6.2`) | `devDependencies` | Removed & synced in `bun.lock` via `bun install` | Zero imports or CLI usages anywhere in `src/`, `scripts/`, or config files. |

## 5. Deleted Public Production Assets (69 files, 42.30 MiB)

| Path | Size | Reason |
| :--- | ---: | :--- |
| `public/assets/aistudio/GOOD_FUCHKA_TASK_017_RESTAURANT_CUSTOMISATION_be41747e.md` | 57,544 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/Paste_December_18__2026_-_8_26PM_28256ace` | 31,702 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_0313934c.png` | 3,094,692 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_146893ee.png` | 924,763 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_182dbc40.png` | 2,364,722 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_25a5a100.png` | 856,007 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_2623e30b.png` | 216,558 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_2caa4623.png` | 460,136 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_31242a12.png` | 933,432 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_3b758ff4.png` | 184,657 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_49353c0e.png` | 425,160 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_5312dd9e.png` | 703,508 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_7d09929f.png` | 2,198,004 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_94eed6d5.png` | 102,671 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_9af22980.png` | 2,923,880 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_9b93df6b.png` | 2,483,551 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_9daea999.png` | 5,061,068 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_b146bb2d.png` | 1,183,038 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_b5bda51f.png` | 1,561,782 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_be6302bb.png` | 1,093,830 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_e2e0640c.png` | 224,852 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_f0125cc0.png` | 1,998,757 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_f0749185.png` | 1,461,213 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_f4ba62ad.png` | 3,670,781 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_f596086e.png` | 976,505 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/aistudio/image_f8fb3529.png` | 229,058 B | Unreferenced AI Studio attachment/reference doc inside public/ (bloating dist/). |
| `public/assets/characters/customer_amara_happy.png` | 159,995 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_amara_neutral.png` | 159,697 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_clara_explaining.png` | 197,917 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_clara_happy.png` | 181,989 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_clara_neutral.png` | 170,309 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_eleanor_happy.png` | 161,229 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_eleanor_neutral.png` | 159,222 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_hannah_explaining.png` | 185,662 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_hannah_happy.png` | 187,746 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_hannah_neutral.png` | 185,488 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_julian_happy.png` | 154,053 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_julian_neutral.png` | 154,813 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_kenji_explaining.png` | 94,530 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_kenji_happy.png` | 159,804 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_kenji_neutral.png` | 156,381 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_liam_happy.png` | 167,320 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_liam_neutral.png` | 161,475 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_marcus_happy.png` | 146,598 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_marcus_neutral.png` | 146,662 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_nabil_explaining.png` | 227,113 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_nabil_happy.png` | 216,730 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_nabil_neutral.png` | 234,243 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_priya_happy.png` | 161,046 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_priya_neutral.png` | 160,587 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_sofia_happy.png` | 182,995 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_sofia_neutral.png` | 176,865 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_tariq.png` | 220,565 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_theo_happy.png` | 163,890 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/characters/customer_theo_neutral.png` | 163,437 B | Legacy v1 customer sprite superseded by FACE_001-FACE_180 seasonal WebP portraits. |
| `public/assets/.gitkeep` | 0 B | Obsolete placeholder file; directory is populated. |
| `public/assets/backgrounds/counter_bg.jpg` | 214,909 B | Unreferenced legacy counter background superseded by counter/restaurant_interior_bg.jpg. |
| `public/assets/backgrounds/counter_foreground.png` | 136,464 B | Unreferenced legacy counter foreground superseded by counter/counter_slab_fg.png. |
| `public/assets/backgrounds/prep_bench_bg.jpg` | 242,997 B | Unreferenced legacy prep background superseded by prep/prep_counter_bg.jpg. |
| `public/assets/counter/preview_counter_screen.png` | 935,434 B | Unused mockup preview screenshot inside public/. |
| `public/assets/loading/preview_loading_screen.png` | 937,915 B | Unused mockup preview screenshot inside public/. |
| `public/assets/prep/equip_doi_chiller.png` | 108,399 B | Unreferenced equipment sprite (kitchenEquipmentCatalog has no image references). |
| `public/assets/prep/equip_filling_press.png` | 125,366 B | Unreferenced equipment sprite (kitchenEquipmentCatalog has no image references). |
| `public/assets/prep/equip_garnish_board.png` | 100,939 B | Unreferenced equipment sprite (kitchenEquipmentCatalog has no image references). |
| `public/assets/prep/equip_shell_rack.png` | 146,623 B | Unreferenced equipment sprite (kitchenEquipmentCatalog has no image references). |
| `public/assets/prep/equip_tok_dispenser.png` | 92,173 B | Unreferenced equipment sprite (kitchenEquipmentCatalog has no image references). |
| `public/assets/props/aloo_chola_bowl.png` | 322,472 B | Unreferenced legacy v1 prop superseded by prep/bin_aloo_chola.png. |
| `public/assets/props/fuchka_shells_basket.png` | 278,115 B | Unreferenced legacy v1 prop superseded by prep/bin_fuchka_shells.png. |
| `public/assets/props/tamarind_tok_pot.png` | 297,381 B | Unreferenced legacy v1 prop superseded by prep/bin_tamarind_tok.png. |

## 6. Deleted `src/assets/images/` Unused Source Files (94 files, 48.19 MiB)

| Path | Size | Reason |
| :--- | ---: | :--- |
| `src/assets/images/bg_counter_shop_1797262687112.jpg` | 832,071 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/bg_prep_bench_1797262691149.jpg` | 894,098 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/char_customer_tariq_1797262688704.jpg` | 500,128 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/concept_1_shuvo_1797264476122.jpg` | 326,480 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/concept_2_nabil_1797264478155.jpg` | 379,830 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/concept_3_babul_1797264480770.jpg` | 353,782 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/concept_4_rafi_1797264481091.jpg` | 347,437 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/counter_front_slab_1797265546288.jpg` | 241,113 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/counter_interior_bg_1797265544640.jpg` | 695,962 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/counter_props_sheet_1797265548689.jpg` | 307,251 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/customer_clara_sprites_1797265549152.jpg` | 377,370 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/customers_sheet_1_1797269785020.jpg` | 283,151 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/customers_sheet_2_1797269788432.jpg` | 420,898 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/customers_sheet_3_1797269790584.jpg` | 426,858 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/customers_sheet_4_1797269791117.jpg` | 391,509 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/customers_sheet_5_1797269792123.jpg` | 422,822 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/dayend_twilight_street_bg_1797269794818.jpg` | 685,224 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/deco_brass_tip_jar_1797274339964.jpg` | 357,994 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/deco_marigold_garland_1797274339818.jpg` | 461,911 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/deco_rickshaw_frame_1797274339147.jpg` | 768,979 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/deco_warm_lanterns_1797274341174.jpg` | 407,157 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/face_001_neighbour_1797677169797.jpg` | 326,955 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/face_002_regular_1797677169124.jpg` | 311,314 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/face_003_student_1797677171919.jpg` | 316,286 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/face_004_architect_1797677173482.jpg` | 380,526 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/face_005_energetic_1797677175335.jpg` | 373,484 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/face_006_teacher_1797677178879.jpg` | 336,157 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/face_007_artist_1797677453335.jpg` | 259,904 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/face_008_professional_1797677454044.jpg` | 371,263 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/face_009_bookshop_1797677455495.jpg` | 339,731 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/face_010_traveller_1797677457501.jpg` | 372,153 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/fuchka_title_bg_1797261388432.jpg` | 893,436 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/garden_courtyard_bg_1797422426037.jpg` | 960,323 B | Byte-identical SHA256 duplicate of public/assets/backgrounds/garden_courtyard_bg.jpg. |
| `src/assets/images/hud_icons_sheet_1797265549632.jpg` | 259,065 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/ingredient_boiled_egg_1797326853609.jpg` | 480,230 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/ingredient_fresh_lime_1797326854898.jpg` | 421,818 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/ingredient_fresh_mint_1797326857495.jpg` | 505,404 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/ingredient_khejur_gur_1797326856207.jpg` | 417,822 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/ingredient_mustard_oil_1797326855759.jpg` | 354,524 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/ingredient_naga_chili_1797326857655.jpg` | 405,928 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/loading_hero_sprites_1797266497435.jpg` | 323,336 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/loading_prep_bg_1797266497093.jpg` | 638,756 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/master28_face_002_regular_1797690790299.jpg` | 714,982 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_002_regular_fixed_1797691098140.jpg` | 824,577 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_004_architect_1797690797792.jpg` | 784,866 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_004_architect_fixed_1797691098545.jpg` | 884,734 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_011_gardener_1797691444980.jpg` | 907,537 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_012_musician_1797691448106.jpg` | 852,054 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_012_musician_v2.jpg` | 536,352 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_016_consultant_1797691451966.jpg` | 891,990 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_020_bookclub_1797692441212.jpg` | 949,297 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_020_bookclub_v2.jpg` | 560,685 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_023_film_student_1797693173717.jpg` | 971,535 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_032_watch_repairer_1797694598485.jpg` | 881,458 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_034_antique_restorer_1797694594621.jpg` | 843,608 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/master28_face_037_museum_tech_1797694856557.jpg` | 956,887 B | Superseded older master28 sheet revision (higher-priority _final/_fixed/_v2 retained for extract_character_sheets.py). |
| `src/assets/images/nabil_expressions_sheet_1797265126219.jpg` | 508,961 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/nabil_poses_sheet_1797265127891.jpg` | 511,673 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/nabil_turnaround_sheet_1797265128869.jpg` | 389,342 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/prep_bins_row1_1797267203431.jpg` | 363,174 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/prep_bins_row2_1797267205787.jpg` | 552,217 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/prep_counter_bg_1797267202370.jpg` | 372,787 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/prep_fuchka_stages_1797267209066.jpg` | 344,841 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/prep_garnish_and_utensils_1797267208443.jpg` | 250,651 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/prep_plate_and_katori_1797267208451.jpg` | 303,774 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/prop_aloo_chola_bowl_1797262694726.jpg` | 620,957 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/prop_fuchka_shells_1797262690577.jpg` | 578,326 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/prop_tamarind_tok_1797262693887.jpg` | 584,614 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_001_neighbour_1797678434240.jpg` | 531,726 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_002_regular_1797678436496.jpg` | 473,009 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_003_student_1797678438283.jpg` | 486,482 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_004_architect_1797678438799.jpg` | 581,351 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_005_energetic_1797678441024.jpg` | 552,497 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_006_teacher_1797678439718.jpg` | 495,489 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_007_artist_1797678569629.jpg` | 452,540 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_008_professional_1797678571328.jpg` | 558,018 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_009_bookshop_1797678571399.jpg` | 497,819 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_010_traveller_1797678570895.jpg` | 565,820 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_011_gardener_1797678855125.jpg` | 634,917 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_012_musician_1797678859188.jpg` | 596,944 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_013_designer_1797678857800.jpg` | 603,697 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_014_volunteer_1797678859702.jpg` | 670,797 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_015_historian_1797678861199.jpg` | 682,598 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_016_consultant_1797678861464.jpg` | 613,201 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_017_art_student_1797690303866.jpg` | 583,497 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_018_market_regular_1797690304121.jpg` | 673,212 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_019_engineer_1797690304115.jpg` | 643,772 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/seasons_face_020_bookclub_1797690306623.jpg` | 718,718 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/shop_spice_jars_1797274343426.jpg` | 330,389 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/shop_upgrades_icons_1797274343448.jpg` | 460,106 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/title_fuchka_emblem_1797263647013.jpg` | 631,858 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/title_mascot_mama_1797263646434.jpg` | 419,077 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/title_street_bg_1797263643189.jpg` | 815,505 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |
| `src/assets/images/title_tok_sticker_1797263647366.jpg` | 389,933 B | Unused raw draft/concept/sliced source sheet unreferenced by runtime code or active scripts. |

## 7. Deleted Superseded QA Captures (53 files, 71.51 MiB)

| Path | Size | Reason |
| :--- | ---: | :--- |
| `qa_output/task017/01_gameplay_default_desktop.png` | 1,510,799 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/02_room_view_default_desktop.png` | 1,473,275 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/03_decor_expanded_desktop.png` | 1,602,294 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/04_walls_apricot_desktop.png` | 1,482,636 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/05_walls_floral_desktop.png` | 1,628,497 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/06_floor_herringbone_desktop.png` | 1,618,295 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/07_floor_encaustic_desktop.png` | 1,659,946 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/08_counter_green_enamel_desktop.png` | 1,653,071 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/09_windows_linked_sage_desktop.png` | 1,583,632 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/10_windows_linked_gingham_desktop.png` | 1,620,201 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/11_styled_room_custom_furniture_desktop.png` | 1,623,818 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/12_reloaded_persisted_desktop.png` | 1,677,724 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/13_decor_mobile_room.png` | 238,772 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/14_decor_mobile_expanded.png` | 268,242 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/baseline_01_gameplay_desktop.png` | 1,547,131 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/baseline_02_decor_desktop.png` | 1,593,096 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/baseline_03_decor_mobile.png` | 242,384 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/baseline_masks.png` | 2,110,759 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/mask_qa_counter.png` | 275,228 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/mask_qa_floor.png` | 1,987,625 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/mask_qa_wall.png` | 2,069,765 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/r2_02_room_view_default_desktop.png` | 1,815,632 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/r2_03_decor_expanded_desktop.png` | 1,488,685 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/r2_11_styled_garland_desktop.png` | 1,806,340 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017/r2_14_mobile_expanded.png` | 270,665 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/05_wall_dusty_blue_beadboard.png` | 1,791,918 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/06_wall_apricot_limewash.png` | 1,791,866 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/07_floor_checkered_sage_default.png` | 1,791,627 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/08_floor_honey_oak_herringbone.png` | 1,791,593 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/09_floor_terracotta_quarry.png` | 1,791,593 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/10_floor_charcoal_slate.png` | 1,791,627 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/11_floor_blue_encaustic.png` | 1,791,627 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/12_counter_oak_default.png` | 1,792,082 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/13_counter_smoked_walnut.png` | 1,792,143 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/14_counter_forest_green.png` | 1,792,082 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/15_counter_ivory_marble.png` | 1,792,082 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/16_counter_charcoal_soapstone.png` | 1,792,082 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/baseline_sage_wall_desktop.png` | 1,842,821 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/counter_mask_qa.png` | 275,228 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/diag_grid.png` | 2,290,795 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/floor_mask_qa.png` | 1,995,116 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5/wall_structure_protection.png` | 1,869,033 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5_proto/00_existing_baseline_1280x720.png` | 1,159,943 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5_proto/02_proto_beadboard_walls_1280x720.png` | 1,123,032 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5_proto/03_proto_sage_marble_slate_curtains_1280x720.png` | 1,122,300 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5_proto/04_proto_wireframe_1280x720.png` | 365,542 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5_proto/05_proto_golden_hour_1280x720.png` | 1,202,998 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5_proto/06_proto_hud_expanded_1280x720.png` | 657,449 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_5_proto/08_proto_night_1280x720.png` | 1,118,615 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_6/01_default_hud_1280x720.png` | 736,486 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_6/09_material_modal_1280x720.png` | 704,083 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_6/11_desktop_1365x768.png` | 1,412,980 B | Superseded intermediate QA capture or redundant diagnostic image. |
| `qa_output/task017_6/raw_tiling_2x2_check.jpg` | 753,479 B | Superseded intermediate QA capture or redundant diagnostic image. |

## 8. Relocated Development Tooling

- `Advanced_Real_ESRGAN_Upscaling_&_Batch_Processing.ipynb` -> `scripts/Advanced_Real_ESRGAN_Upscaling_&_Batch_Processing.ipynb` (Keep root clean; group dev/batch tool under scripts/.)

## 9. Retained & Protected Assets / Candidates

- **`public/assets/characters/portraits/` (5,040 WebP files):** 100% preserved (180 characters × 4 seasons × 7 expressions).
- **`public/assets/environment/` (24 files):** 100% preserved (4×4 seasonal exteriors + 8 weather sprite atlases retained for the seasonal environment system).
- **`public/assets/restaurant/` (82 files):** 100% preserved (approved `interior_shell_master.png`, 48 original assets, surface masks, upgrade atlases, manifest, and Task 017.6 PBR material library including `atlases/material_contact_sheet.jpg`).
- **`src/assets/images/` (51 retained files):** 6 Task 017.6 base watercolor textures required by `scripts/buildPrototypeMaterials.mjs` + 45 winning highest-priority `master28_face_001..045` sheets read by `scripts/extract_character_sheets.py`.
- **`src/prototype/restaurant3d/`:** 100% preserved (active isolated Three.js hybrid 2.5D/3D prototype).
- **`src/game/day/economySimulator.ts`:** Retained — actively imported by `src/game/day/economyRebalance.test.ts`.
- **`qa_output/` canonical evidence (22 files):** Retained `BASELINE.md` docs, Task 017 & 017.5 representative baselines, Task 017.5 prototype before-baseline, and final Task 017.6 captures (midday, brick/walnut, carved oak/curtains, golden/blue/night, wireframe, 1920×1080, mobile 390×844 & 430×932, close-up, before/after comparison, material contact sheet, and 2×2 tiling proof).
- **`.playwright-cli/`:** Removed and added to `.gitignore`.

## 10. Post-Cleanup Verification Results

- `npm run lint` (`tsc --noEmit`): **0 errors**
- `npm run build` (`tsc --noEmit && vite build`): **Succeeded** (`dist/` reduced by 47.25 MiB)
- `npm test` (23 gameplay test files): **147 / 147 passing**
- Prototype tests (`roomModel.test.ts`, `materialLibrary.test.ts`): **11 / 11 passing**
- Manifest & URL validation: `assetManifest.ts` (`80/80`), `restaurant/asset-manifest.json` (`49/49`), `materialCatalog.ts` (`41/41`), `roomModel.ts` (`20/20`) — **0 missing**
- Exact SHA-256 duplicates (`src/assets/images/` + non-portrait `public/`): **0 remaining**
- Headless Chromium smoke check (desktop `1280×720` & mobile `390×844`): **0 console errors, 0 warnings, 0 failed network requests** on both `/` and `/prototype-3d.html` (`89` draw calls, `3,120` tris, `74` textures, `~95 MB` VRAM, `ready: true`).
