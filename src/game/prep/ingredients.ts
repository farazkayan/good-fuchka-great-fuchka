import { ASSET_KEYS, LOADING_ASSET_KEYS } from '../assets/assetManifest';

export type PrepToolId =
  | 'shells'
  | 'aloo_chola'
  | 'onion'
  | 'cilantro'
  | 'chili'
  | 'tamarind_tok'
  | 'bhaja_masala'
  | 'black_salt';

export interface PrepIngredientDefinition {
  readonly id: PrepToolId;
  readonly label: string;
  readonly hint: string;
  readonly binTextureKey: string;
  readonly dragTextureKey: string;
  readonly dragScale: number;
  readonly railX: number;
  readonly railY: number;
  readonly binScale: number;
  readonly requiresUnlock?: boolean;
}

/**
 * Structured data for the 6 starter interactive containers arranged across the upper prep counter rail.
 */
export const PREP_INGREDIENTS: readonly PrepIngredientDefinition[] = [
  {
    id: 'shells',
    label: 'Fuchka Shells',
    hint: 'Drag onto plate (or tap) to place crispy shells',
    binTextureKey: ASSET_KEYS.PREP_BIN_SHELLS,
    dragTextureKey: ASSET_KEYS.PREP_SHELL_WHOLE,
    dragScale: 0.54,
    railX: 132,
    railY: 170,
    binScale: 0.72,
  },
  {
    id: 'aloo_chola',
    label: 'Aloo & Chola',
    hint: 'Scoop spiced potato & chickpea into cracked shells',
    binTextureKey: ASSET_KEYS.PREP_BIN_ALOO_CHOLA,
    dragTextureKey: ASSET_KEYS.PREP_UTENSIL_SPOON,
    dragScale: 0.66,
    railX: 332,
    railY: 170,
    binScale: 0.72,
  },
  {
    id: 'onion',
    label: 'Red Onion',
    hint: 'Sprinkle diced red onion onto filled fuchka',
    binTextureKey: ASSET_KEYS.PREP_BIN_RED_ONION,
    dragTextureKey: ASSET_KEYS.PREP_GARNISH_ONION,
    dragScale: 0.56,
    railX: 524,
    railY: 170,
    binScale: 0.68,
  },
  {
    id: 'cilantro',
    label: 'Cilantro',
    hint: 'Top filled fuchka with fresh coriander leaves',
    binTextureKey: ASSET_KEYS.PREP_BIN_CILANTRO,
    dragTextureKey: ASSET_KEYS.PREP_GARNISH_CILANTRO,
    dragScale: 0.58,
    railX: 696,
    railY: 170,
    binScale: 0.68,
  },
  {
    id: 'chili',
    label: 'Green Chili',
    hint: '1× Medium spice · 2× Extra spicy',
    binTextureKey: ASSET_KEYS.PREP_BIN_GREEN_CHILI,
    dragTextureKey: ASSET_KEYS.PREP_GARNISH_CHILI,
    dragScale: 0.58,
    railX: 868,
    railY: 170,
    binScale: 0.68,
  },
  {
    id: 'tamarind_tok',
    label: 'Tamarind Tok',
    hint: 'Pour into center katori · 1× Regular · 2× Extra tangy',
    binTextureKey: ASSET_KEYS.PREP_BIN_TAMARIND_TOK,
    dragTextureKey: LOADING_ASSET_KEYS.LOADING_TOK_LADLE,
    dragScale: 0.58,
    railX: 1084,
    railY: 168,
    binScale: 0.72,
  },
];

/**
 * Unlockable artisan Bengali spice jars placed cleanly along the lower-right prep bench
 * ONLY once purchased in the After-Hours Ingredients shop.
 */
export const UNLOCKABLE_PREP_INGREDIENTS: readonly PrepIngredientDefinition[] = [
  {
    id: 'bhaja_masala',
    label: 'Bhaja Masala',
    hint: 'Sprinkle house-roasted cumin & spice blend onto filled shells',
    binTextureKey: ASSET_KEYS.SHOP_INGREDIENT_BHAJA_MASALA,
    dragTextureKey: ASSET_KEYS.SHOP_INGREDIENT_BHAJA_MASALA,
    dragScale: 0.28,
    railX: 966,
    railY: 564,
    binScale: 0.44,
    requiresUnlock: true,
  },
  {
    id: 'black_salt',
    label: 'Bit Lobon',
    hint: 'Add an aromatic pinch of rose-pink black salt onto filled shells',
    binTextureKey: ASSET_KEYS.SHOP_INGREDIENT_BLACK_SALT,
    dragTextureKey: ASSET_KEYS.SHOP_INGREDIENT_BLACK_SALT,
    dragScale: 0.28,
    railX: 1138,
    railY: 564,
    binScale: 0.42,
    requiresUnlock: true,
  },
];

export const ALL_PREP_INGREDIENTS: readonly PrepIngredientDefinition[] = [
  ...PREP_INGREDIENTS,
  ...UNLOCKABLE_PREP_INGREDIENTS,
];

export function getIngredientById(id: PrepToolId): PrepIngredientDefinition {
  const found = ALL_PREP_INGREDIENTS.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Unknown prep ingredient id: ${id}`);
  }
  return found;
}
