import { ASSET_KEYS, LOADING_ASSET_KEYS } from '../assets/assetManifest';

export type PrepToolId =
  | 'shells'
  | 'aloo_chola'
  | 'onion'
  | 'cilantro'
  | 'chili'
  | 'tamarind_tok'
  | 'bhaja_masala'
  | 'black_salt'
  | 'boiled_egg'
  | 'mustard_oil'
  | 'lime'
  | 'fresh_mint'
  | 'khejur_gur'
  | 'naga_chili';

export type PantryCategory = 'spices' | 'toppings' | 'tok';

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
  readonly pantryCategory?: PantryCategory;
  readonly prepTarget?: 'base' | 'shell' | 'katori';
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
    prepTarget: 'base',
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
    prepTarget: 'shell',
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
    prepTarget: 'shell',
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
    prepTarget: 'shell',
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
    prepTarget: 'shell',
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
    prepTarget: 'katori',
  },
];

/**
 * Unlockable Bengali specialty ingredients arranged in the lower-right Specialty Pantry Tray
 * ONLY once purchased in the After-Hours Ingredients shop.
 */
export const UNLOCKABLE_PREP_INGREDIENTS: readonly PrepIngredientDefinition[] = [
  {
    id: 'bhaja_masala',
    label: 'Bhaja Masala',
    hint: 'Sprinkle house-roasted cumin & spice blend onto filled shells',
    binTextureKey: ASSET_KEYS.SHOP_INGREDIENT_BHAJA_MASALA,
    dragTextureKey: ASSET_KEYS.SHOP_INGREDIENT_BHAJA_MASALA,
    dragScale: 0.25,
    railX: 918,
    railY: 582,
    binScale: 0.26,
    requiresUnlock: true,
    pantryCategory: 'spices',
    prepTarget: 'shell',
  },
  {
    id: 'black_salt',
    label: 'Bit Lobon',
    hint: 'Add an aromatic pinch of rose-pink black salt onto filled shells',
    binTextureKey: ASSET_KEYS.SHOP_INGREDIENT_BLACK_SALT,
    dragTextureKey: ASSET_KEYS.SHOP_INGREDIENT_BLACK_SALT,
    dragScale: 0.25,
    railX: 1052,
    railY: 582,
    binScale: 0.25,
    requiresUnlock: true,
    pantryCategory: 'spices',
    prepTarget: 'shell',
  },
  {
    id: 'mustard_oil',
    label: 'Mustard Oil',
    hint: 'Drizzle pungent raw shorishar tel onto filled shells',
    binTextureKey: ASSET_KEYS.SHOP_INGREDIENT_MUSTARD_OIL,
    dragTextureKey: ASSET_KEYS.SHOP_INGREDIENT_MUSTARD_OIL,
    dragScale: 0.22,
    railX: 1186,
    railY: 582,
    binScale: 0.21,
    requiresUnlock: true,
    pantryCategory: 'spices',
    prepTarget: 'shell',
  },
  {
    id: 'boiled_egg',
    label: 'Grated Egg',
    hint: 'Shower fluffy grated boiled dim onto filled shells',
    binTextureKey: ASSET_KEYS.SHOP_INGREDIENT_BOILED_EGG,
    dragTextureKey: ASSET_KEYS.SHOP_INGREDIENT_BOILED_EGG,
    dragScale: 0.21,
    railX: 918,
    railY: 582,
    binScale: 0.22,
    requiresUnlock: true,
    pantryCategory: 'toppings',
    prepTarget: 'shell',
  },
  {
    id: 'naga_chili',
    label: 'Naga Chili',
    hint: 'Dot fiery Sylheti Naga chili onto filled shells',
    binTextureKey: ASSET_KEYS.SHOP_INGREDIENT_NAGA_CHILI,
    dragTextureKey: ASSET_KEYS.SHOP_INGREDIENT_NAGA_CHILI,
    dragScale: 0.21,
    railX: 1052,
    railY: 582,
    binScale: 0.22,
    requiresUnlock: true,
    pantryCategory: 'toppings',
    prepTarget: 'shell',
  },
  {
    id: 'lime',
    label: 'Fresh Lime',
    hint: 'Squeeze Bengali lebu into poured Tamarind Tok in the katori',
    binTextureKey: ASSET_KEYS.SHOP_INGREDIENT_FRESH_LIME,
    dragTextureKey: ASSET_KEYS.SHOP_INGREDIENT_FRESH_LIME,
    dragScale: 0.21,
    railX: 918,
    railY: 582,
    binScale: 0.22,
    requiresUnlock: true,
    pantryCategory: 'tok',
    prepTarget: 'katori',
  },
  {
    id: 'fresh_mint',
    label: 'Fresh Mint',
    hint: 'Steep cool pudina leaves into poured Tamarind Tok in the katori',
    binTextureKey: ASSET_KEYS.SHOP_INGREDIENT_FRESH_MINT,
    dragTextureKey: ASSET_KEYS.SHOP_INGREDIENT_FRESH_MINT,
    dragScale: 0.2,
    railX: 1052,
    railY: 582,
    binScale: 0.21,
    requiresUnlock: true,
    pantryCategory: 'tok',
    prepTarget: 'katori',
  },
  {
    id: 'khejur_gur',
    label: 'Khejur Gur',
    hint: 'Swirl sweet winter date molasses into poured Tamarind Tok',
    binTextureKey: ASSET_KEYS.SHOP_INGREDIENT_KHEJUR_GUR,
    dragTextureKey: ASSET_KEYS.SHOP_INGREDIENT_KHEJUR_GUR,
    dragScale: 0.2,
    railX: 1186,
    railY: 582,
    binScale: 0.21,
    requiresUnlock: true,
    pantryCategory: 'tok',
    prepTarget: 'katori',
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

export function isTokAdditionTool(id: PrepToolId | null): id is 'lime' | 'fresh_mint' | 'khejur_gur' {
  return id === 'lime' || id === 'fresh_mint' || id === 'khejur_gur';
}
