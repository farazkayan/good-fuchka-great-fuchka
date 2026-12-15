import type { PrepToolId } from './ingredients';
import type { DishType } from './recipes';

export interface PrepBinPlacement {
  readonly id: PrepToolId;
  readonly localX: number;
  readonly localY: number;
  readonly width: number;
  readonly height: number;
  readonly columnGroup: 'base' | 'grid';
  readonly row: number;
  readonly col: number;
}

export interface PrepTableBounds {
  readonly tableX: number;
  readonly tableY: number;
  readonly tableW: number;
  readonly tableH: number;
  readonly binAreaBottomY: number;
  readonly matCenterX: number;
  readonly matCenterY: number;
  readonly matW: number;
  readonly matH: number;
}

/**
 * Unified Good Pizza, Great Pizza-inspired top-down stainless-steel prep table geometry
 * on the 1280x720 logical Prep Station panel.
 */
export const PREP_TABLE_BOUNDS: PrepTableBounds = {
  tableX: 184,
  tableY: 78,
  tableW: 832,
  tableH: 546,
  binAreaBottomY: 354,
  matCenterX: 600,
  matCenterY: 486,
  matW: 416,
  matH: 242,
};

const BASE_BIN_W = 124;
const BASE_BIN_H = 80;
const BASE_COL_X = 258;

const GRID_BIN_W = 122;
const GRID_BIN_H = 80;
const GRID_START_X = 398;
const GRID_STEP_X = 133;
const GRID_COLS = 5;

const ROW_CENTERS_Y: readonly number[] = [129, 217, 305];

/**
 * Ordered stainless-steel topping/garnish/infusion bins for Classic Fuchka.
 * Only unlocked bins are placed so the prep table grows row-by-row as the restaurant progresses.
 */
export const CLASSIC_GRID_ORDER: readonly PrepToolId[] = [
  'onion',
  'cilantro',
  'chili',
  'bhaja_masala',
  'black_salt',
  'mustard_oil',
  'boiled_egg',
  'naga_chili',
  'lime',
  'fresh_mint',
  'khejur_gur',
];

/**
 * Ordered stainless-steel topping/garnish/chutney bins for Doi Fuchka.
 */
export const DOI_GRID_ORDER: readonly PrepToolId[] = [
  'onion',
  'cilantro',
  'chili',
  'tamarind_chutney',
  'sev_bhujia',
  'crisp_cucumber',
  'bhaja_masala',
  'black_salt',
];

/**
 * Computes exact non-overlapping top-down stainless-steel bin placements for every
 * currently unlocked ingredient relevant to the active dish mode.
 *
 * Left base column (3 rows):
 *   Row 0: Fuchka Shells
 *   Row 1: Aloo & Chola
 *   Row 2: Tamarind Tok (Classic) OR Sweet Doi (Doi Fuchka)
 *
 * Right 5x3 grid:
 *   All unlocked garnishes, spices, oils, toppings, and tok/doi additions laid out
 *   simultaneously with zero hidden tabs.
 */
export function computePrepGridPlacements(
  dishMode: DishType,
  unlockedIngredients: readonly string[],
): readonly PrepBinPlacement[] {
  const unlockedSet = new Set<string>(unlockedIngredients);
  const placements: PrepBinPlacement[] = [];

  // 1. Left core base column (always 3 clean rows matching GPGP's left sauce/cheese column)
  placements.push({
    id: 'shells',
    localX: BASE_COL_X,
    localY: ROW_CENTERS_Y[0]!,
    width: BASE_BIN_W,
    height: BASE_BIN_H,
    columnGroup: 'base',
    row: 0,
    col: 0,
  });
  placements.push({
    id: 'aloo_chola',
    localX: BASE_COL_X,
    localY: ROW_CENTERS_Y[1]!,
    width: BASE_BIN_W,
    height: BASE_BIN_H,
    columnGroup: 'base',
    row: 1,
    col: 0,
  });

  if (dishMode === 'doi_fuchka') {
    if (unlockedSet.has('sweet_yogurt')) {
      placements.push({
        id: 'sweet_yogurt',
        localX: BASE_COL_X,
        localY: ROW_CENTERS_Y[2]!,
        width: BASE_BIN_W,
        height: BASE_BIN_H,
        columnGroup: 'base',
        row: 2,
        col: 0,
      });
    }
  } else {
    placements.push({
      id: 'tamarind_tok',
      localX: BASE_COL_X,
      localY: ROW_CENTERS_Y[2]!,
      width: BASE_BIN_W,
      height: BASE_BIN_H,
      columnGroup: 'base',
      row: 2,
      col: 0,
    });
  }

  // 2. Right expandable stainless-steel topping/garnish/specialty bin grid
  const orderedIds =
    dishMode === 'doi_fuchka' ? DOI_GRID_ORDER : CLASSIC_GRID_ORDER;
  const visibleIds = orderedIds.filter((id) => {
    if (id === 'onion' || id === 'cilantro' || id === 'chili') {
      return true;
    }
    return unlockedSet.has(id);
  });

  visibleIds.forEach((id, index) => {
    const row = Math.floor(index / GRID_COLS);
    const col = index % GRID_COLS;
    const localY = ROW_CENTERS_Y[row] ?? ROW_CENTERS_Y[ROW_CENTERS_Y.length - 1]!;
    placements.push({
      id,
      localX: GRID_START_X + col * GRID_STEP_X,
      localY,
      width: GRID_BIN_W,
      height: GRID_BIN_H,
      columnGroup: 'grid',
      row,
      col,
    });
  });

  return placements;
}
