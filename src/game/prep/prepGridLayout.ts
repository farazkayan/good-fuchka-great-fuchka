import type { PrepToolId } from './ingredients';
import type { DishType } from './recipes';

export type ShelfTier = 'upper_spice' | 'counter_ledge';

/**
 * The four physical culinary zones of the Bengali fuchka preparation station:
 * - `shells_station`: Zone A — Hero main Fuchka Shells basket workstation on the left.
 * - `solids_garnishes`: Zone B — Solid fillings & fresh garnishes (Aloo & Chola, Onion,
 *   Cilantro, Green Chili, Grated Egg, Crunchy Sev, Cucumber).
 * - `tok_liquids`: Zone C — Dedicated liquid & tok station on the right (prominent Tamarind
 *   Tok clay pot / Sweet Doi matka, Mustard Oil, Tamarind Chutney, Lime, Fresh Mint, Khejur Gur).
 * - `spices_seasonings`: Zone D — Compact elevated wooden spice rack for dry seasonings
 *   (Bhaja Masala, Bit Lobon, Naga Chili).
 */
export type IngredientZoneId =
  | 'shells_station'
  | 'solids_garnishes'
  | 'tok_liquids'
  | 'spices_seasonings';

export interface PrepBinPlacement {
  readonly id: PrepToolId;
  readonly zone: IngredientZoneId;
  readonly localX: number;
  readonly localY: number;
  readonly width: number;
  readonly height: number;
  readonly columnGroup: 'base' | 'grid';
  readonly shelfTier: ShelfTier;
  readonly row: number;
  readonly col: number;
}

export interface KitchenZoneBounds {
  readonly id: IngredientZoneId;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly labelX: number;
  readonly labelY: number;
}

export interface PrepTableBounds {
  readonly tableX: number;
  readonly tableY: number;
  readonly tableW: number;
  readonly tableH: number;
  readonly binAreaBottomY: number;
  readonly upperShelfY: number;
  readonly counterLedgeY: number;
  readonly matCenterX: number;
  readonly matCenterY: number;
  readonly matW: number;
  readonly matH: number;
}

/**
 * Physical kitchen counter geometry on the 1280x720 logical Prep Station panel.
 *
 * - Back-of-counter ingredient zones occupy y = 72..268, leaving the sunlit golden-oak
 *   preparation workspace (y = 268..620, ~64.5% of usable kitchen height) open & unobstructed.
 * - Central plate assembly sits cleanly at (640, 446) directly over the painted dashed zone
 *   on `prep_counter_bg.jpg`.
 */
export const PREP_TABLE_BOUNDS: PrepTableBounds = {
  tableX: 24,
  tableY: 72,
  tableW: 1232,
  tableH: 548,
  binAreaBottomY: 268,
  upperShelfY: 112,
  counterLedgeY: 214,
  matCenterX: 640,
  matCenterY: 446,
  matW: 416,
  matH: 256,
};

/**
 * Physical architectural regions for each of the four culinary zones along the back counter.
 * Used by PrepView to render subtle woven mats, teak wooden shelves, coasters, and dividers
 * without introducing any enclosing UI panels or category tabs.
 */
export const KITCHEN_ZONE_BOUNDS: Readonly<
  Record<IngredientZoneId, KitchenZoneBounds>
> = {
  shells_station: {
    id: 'shells_station',
    label: 'FUCHKA STATION',
    x: 28,
    y: 138,
    width: 212,
    height: 126,
    labelX: 134,
    labelY: 263,
  },
  solids_garnishes: {
    id: 'solids_garnishes',
    label: 'SOLIDS & GARNISHES',
    x: 258,
    y: 162,
    width: 604,
    height: 102,
    labelX: 560,
    labelY: 263,
  },
  tok_liquids: {
    id: 'tok_liquids',
    label: 'TOK & LIQUIDS',
    x: 892,
    y: 152,
    width: 360,
    height: 112,
    labelX: 1072,
    labelY: 263,
  },
  spices_seasonings: {
    id: 'spices_seasonings',
    label: 'SPICES & SEASONINGS',
    x: 260,
    y: 75,
    width: 322,
    height: 78,
    labelX: 421,
    labelY: 151,
  },
};

/**
 * Upper teak wall-shelf plank bounds for unlocked Zone B solid toppings & Zone C tok infusions.
 */
export const UPPER_ZONE_SHELF_BOUNDS = {
  solids_upper: {
    x: 602,
    y: 75,
    width: 260,
    height: 78,
    label: 'TOPPINGS',
    labelX: 732,
    labelY: 151,
  },
  tok_upper: {
    x: 894,
    y: 75,
    width: 358,
    height: 78,
    label: 'TOK INFUSIONS',
    labelX: 1073,
    labelY: 151,
  },
} as const;

interface FixedSlotSpec {
  readonly zone: IngredientZoneId;
  readonly shelfTier: ShelfTier;
  readonly localX: number;
  readonly localY: number;
  readonly width: number;
  readonly height: number;
  readonly columnGroup: 'base' | 'grid';
  readonly row: number;
  readonly col: number;
}

/**
 * Fixed physical coordinates for every playable ingredient in the kitchen.
 * Because every ingredient owns a permanent physical spot inside its culinary zone,
 * unlocking new ingredients visibly stocks the shelves without shifting existing containers.
 */
const INGREDIENT_SLOT_SPECS: Readonly<Record<PrepToolId, FixedSlotSpec>> = {
  // Zone A — Main Fuchka Station (largest, most prominent hero basket on the left counter ledge)
  shells: {
    zone: 'shells_station',
    shelfTier: 'counter_ledge',
    localX: 133,
    localY: 202,
    width: 188,
    height: 116,
    columnGroup: 'base',
    row: 1,
    col: 0,
  },

  // Zone B — Solid Ingredients & Garnishes (main counter ledge bowls & trays)
  aloo_chola: {
    zone: 'solids_garnishes',
    shelfTier: 'counter_ledge',
    localX: 336,
    localY: 214,
    width: 132,
    height: 90,
    columnGroup: 'base',
    row: 1,
    col: 1,
  },
  onion: {
    zone: 'solids_garnishes',
    shelfTier: 'counter_ledge',
    localX: 480,
    localY: 214,
    width: 132,
    height: 90,
    columnGroup: 'grid',
    row: 1,
    col: 2,
  },
  cilantro: {
    zone: 'solids_garnishes',
    shelfTier: 'counter_ledge',
    localX: 624,
    localY: 214,
    width: 132,
    height: 90,
    columnGroup: 'grid',
    row: 1,
    col: 3,
  },
  chili: {
    zone: 'solids_garnishes',
    shelfTier: 'counter_ledge',
    localX: 768,
    localY: 214,
    width: 132,
    height: 90,
    columnGroup: 'grid',
    row: 1,
    col: 4,
  },
  // Zone B — Upper solid toppings perch (right above the solid garnishes)
  boiled_egg: {
    zone: 'solids_garnishes',
    shelfTier: 'upper_spice',
    localX: 735,
    localY: 112,
    width: 116,
    height: 74,
    columnGroup: 'grid',
    row: 0,
    col: 3,
  },
  sev_bhujia: {
    zone: 'solids_garnishes',
    shelfTier: 'upper_spice',
    localX: 670,
    localY: 112,
    width: 116,
    height: 74,
    columnGroup: 'grid',
    row: 0,
    col: 3,
  },
  crisp_cucumber: {
    zone: 'solids_garnishes',
    shelfTier: 'upper_spice',
    localX: 798,
    localY: 112,
    width: 116,
    height: 74,
    columnGroup: 'grid',
    row: 0,
    col: 4,
  },

  // Zone C — Tok & Liquid Ingredients (prominent main pot + pouring vessels & upper infusions)
  tamarind_tok: {
    zone: 'tok_liquids',
    shelfTier: 'counter_ledge',
    localX: 1004,
    localY: 210,
    width: 168,
    height: 106,
    columnGroup: 'base',
    row: 1,
    col: 5,
  },
  sweet_yogurt: {
    zone: 'tok_liquids',
    shelfTier: 'counter_ledge',
    localX: 1004,
    localY: 210,
    width: 168,
    height: 106,
    columnGroup: 'base',
    row: 1,
    col: 5,
  },
  mustard_oil: {
    zone: 'tok_liquids',
    shelfTier: 'counter_ledge',
    localX: 1176,
    localY: 214,
    width: 120,
    height: 90,
    columnGroup: 'grid',
    row: 1,
    col: 6,
  },
  tamarind_chutney: {
    zone: 'tok_liquids',
    shelfTier: 'counter_ledge',
    localX: 1176,
    localY: 214,
    width: 120,
    height: 90,
    columnGroup: 'grid',
    row: 1,
    col: 6,
  },
  lime: {
    zone: 'tok_liquids',
    shelfTier: 'upper_spice',
    localX: 958,
    localY: 112,
    width: 108,
    height: 74,
    columnGroup: 'grid',
    row: 0,
    col: 5,
  },
  fresh_mint: {
    zone: 'tok_liquids',
    shelfTier: 'upper_spice',
    localX: 1074,
    localY: 112,
    width: 108,
    height: 74,
    columnGroup: 'grid',
    row: 0,
    col: 6,
  },
  khejur_gur: {
    zone: 'tok_liquids',
    shelfTier: 'upper_spice',
    localX: 1190,
    localY: 112,
    width: 108,
    height: 74,
    columnGroup: 'grid',
    row: 0,
    col: 7,
  },

  // Zone D — Spices & Seasonings (compact elevated wooden spice rack)
  bhaja_masala: {
    zone: 'spices_seasonings',
    shelfTier: 'upper_spice',
    localX: 318,
    localY: 112,
    width: 98,
    height: 74,
    columnGroup: 'grid',
    row: 0,
    col: 0,
  },
  black_salt: {
    zone: 'spices_seasonings',
    shelfTier: 'upper_spice',
    localX: 422,
    localY: 112,
    width: 98,
    height: 74,
    columnGroup: 'grid',
    row: 0,
    col: 1,
  },
  naga_chili: {
    zone: 'spices_seasonings',
    shelfTier: 'upper_spice',
    localX: 526,
    localY: 112,
    width: 98,
    height: 74,
    columnGroup: 'grid',
    row: 0,
    col: 2,
  },
};

export const CLASSIC_COUNTER_ORDER: readonly PrepToolId[] = [
  'shells',
  'aloo_chola',
  'onion',
  'cilantro',
  'chili',
  'tamarind_tok',
  'mustard_oil',
];

export const DOI_COUNTER_ORDER: readonly PrepToolId[] = [
  'shells',
  'aloo_chola',
  'onion',
  'cilantro',
  'chili',
  'sweet_yogurt',
  'tamarind_chutney',
];

export const CLASSIC_GRID_ORDER: readonly PrepToolId[] = [
  'bhaja_masala',
  'black_salt',
  'naga_chili',
  'boiled_egg',
  'lime',
  'fresh_mint',
  'khejur_gur',
];

export const DOI_GRID_ORDER: readonly PrepToolId[] = [
  'bhaja_masala',
  'black_salt',
  'sev_bhujia',
  'crisp_cucumber',
];

export function getIngredientZone(id: PrepToolId): IngredientZoneId {
  return INGREDIENT_SLOT_SPECS[id].zone;
}

export function getFixedIngredientPlacement(id: PrepToolId): PrepBinPlacement {
  const spec = INGREDIENT_SLOT_SPECS[id];
  return {
    id,
    ...spec,
  };
}

function isCoreStarterIngredient(id: PrepToolId): boolean {
  return (
    id === 'shells' ||
    id === 'aloo_chola' ||
    id === 'onion' ||
    id === 'cilantro' ||
    id === 'chili' ||
    id === 'tamarind_tok'
  );
}

/**
 * Computes exact non-overlapping physical kitchen zone placements for every currently
 * unlocked ingredient relevant to the active dish mode:
 *
 * - Zone A (`shells_station`): Large, prominent Fuchka Shells basket on the left counter ledge.
 * - Zone B (`solids_garnishes`): Aloo & Chola, Red Onion, Cilantro, Green Chili on the central
 *   ledge + Grated Egg (Classic) or Crunchy Sev & Cucumber (Doi) perched directly above.
 * - Zone C (`tok_liquids`): Prominent Tamarind Tok clay pot (Classic) or Sweet Doi matka (Doi)
 *   + Mustard Oil / Tamarind Chutney pouring vessel on the right liquid ledge + Lime, Fresh Mint
 *   & Khejur Gur on the liquid shelf directly above.
 * - Zone D (`spices_seasonings`): Compact wooden spice rack for Bhaja Masala, Bit Lobon, and
 *   Naga Chili.
 */
export function computePrepGridPlacements(
  dishMode: DishType,
  unlockedIngredients: readonly string[],
): readonly PrepBinPlacement[] {
  const unlockedSet = new Set<string>(unlockedIngredients);
  const orderedIds =
    dishMode === 'doi_fuchka'
      ? [...DOI_COUNTER_ORDER, ...DOI_GRID_ORDER]
      : [...CLASSIC_COUNTER_ORDER, ...CLASSIC_GRID_ORDER];

  const placements: PrepBinPlacement[] = [];
  for (const id of orderedIds) {
    if (!isCoreStarterIngredient(id) && !unlockedSet.has(id)) {
      continue;
    }
    placements.push(getFixedIngredientPlacement(id));
  }

  return placements;
}
