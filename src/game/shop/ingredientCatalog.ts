import { ASSET_KEYS } from '../assets/assetManifest';
import type {
  PlayableIngredientId,
  ShopIngredientCategory,
  ShopIngredientDefinition,
  ShopIngredientId,
} from './shopTypes';

export const STARTER_UNLOCKED_INGREDIENTS: readonly PlayableIngredientId[] = [
  'shells',
  'aloo_chola',
  'onion',
  'cilantro',
  'chili',
  'tamarind_tok',
];

export const INGREDIENT_CATEGORY_LABELS: Readonly<
  Record<ShopIngredientCategory, string>
> = {
  fuchka: 'Fuchka Core',
  garnishes: 'Fresh Garnishes',
  seasonings: 'Seasonings',
  special: 'Special Toppings',
};

export const INGREDIENT_CATALOG: readonly ShopIngredientDefinition[] = [
  // Starter Core Ingredients (always unlocked from Day 1)
  {
    id: 'shells',
    name: 'Crisp Fuchka Shells',
    subtitle: 'Golden puffed semolina puri fried fresh each morning.',
    category: 'fuchka',
    iconKey: ASSET_KEYS.PREP_BIN_SHELLS,
    accentColor: 0xd99646,
    unlockCost: 0,
    usageCost: 0.2,
    starterUnlocked: true,
    playable: true,
    menuBonus: 0,
    supportedDishes: ['classic_fuchka', 'doi_fuchka', 'chotpoti'],
  },
  {
    id: 'aloo_chola',
    name: 'Spiced Aloo & Chola',
    subtitle: 'Mashed potato, yellow peas & warm chaat aromatics.',
    category: 'fuchka',
    iconKey: ASSET_KEYS.PREP_BIN_ALOO_CHOLA,
    accentColor: 0xc98b3e,
    unlockCost: 0,
    usageCost: 0.25,
    starterUnlocked: true,
    playable: true,
    menuBonus: 0,
  },
  {
    id: 'tamarind_tok',
    name: 'Tamarind Tok',
    subtitle: 'Signature tangy-sweet Dhaka tamarind water in brass pot.',
    category: 'fuchka',
    iconKey: ASSET_KEYS.PREP_BIN_TAMARIND_TOK,
    accentColor: 0x9b5435,
    unlockCost: 0,
    usageCost: 0.25,
    starterUnlocked: true,
    playable: true,
    menuBonus: 0,
  },
  {
    id: 'onion',
    name: 'Diced Red Onion',
    subtitle: 'Crisp finely chopped red onion for savory crunch.',
    category: 'garnishes',
    iconKey: ASSET_KEYS.PREP_BIN_RED_ONION,
    accentColor: 0xb05378,
    unlockCost: 0,
    usageCost: 0.08,
    starterUnlocked: true,
    playable: true,
    menuBonus: 0,
  },
  {
    id: 'cilantro',
    name: 'Fresh Cilantro',
    subtitle: 'Bright dhonia leaves snipped right before service.',
    category: 'garnishes',
    iconKey: ASSET_KEYS.PREP_BIN_CILANTRO,
    accentColor: 0x4f9252,
    unlockCost: 0,
    usageCost: 0.08,
    starterUnlocked: true,
    playable: true,
    menuBonus: 0,
  },
  {
    id: 'chili',
    name: 'Green Chili',
    subtitle: 'Zesty kacha morich slices for authentic Dhaka heat.',
    category: 'garnishes',
    iconKey: ASSET_KEYS.PREP_BIN_GREEN_CHILI,
    accentColor: 0x5c9b46,
    unlockCost: 0,
    usageCost: 0.08,
    starterUnlocked: true,
    playable: true,
    menuBonus: 0,
  },

  // Playable Purchasable Seasonings (genuinely usable in kitchen + requested by customers once unlocked!)
  {
    id: 'bhaja_masala',
    name: 'Bhaja Masala',
    subtitle: 'House-roasted cumin & coriander spice dust. Adds +৳1.50 per order!',
    category: 'seasonings',
    iconKey: ASSET_KEYS.SHOP_INGREDIENT_BHAJA_MASALA,
    accentColor: 0xc27730,
    unlockCost: 14,
    usageCost: 0.1,
    starterUnlocked: false,
    playable: true,
    menuBonus: 1.5,
    supportedDishes: ['classic_fuchka', 'chotpoti'],
  },
  {
    id: 'black_salt',
    name: 'Bit Lobon (Black Salt)',
    subtitle: 'Aromatic Himalayan rose-pink salt pinch. Adds +৳1.25 per order!',
    category: 'seasonings',
    iconKey: ASSET_KEYS.SHOP_INGREDIENT_BLACK_SALT,
    accentColor: 0xd98a98,
    unlockCost: 18,
    usageCost: 0.08,
    starterUnlocked: false,
    playable: true,
    menuBonus: 1.25,
    supportedDishes: ['classic_fuchka', 'doi_fuchka', 'chotpoti'],
  },

  // Future Recipe & Story-Locked Menu Additions (structured for future Doi Fuchka & Chotpoti; never purchasable until implemented)
  {
    id: 'sweet_yogurt',
    name: 'Sweet Doi (Yogurt)',
    subtitle: 'Velvety whisked yogurt drizzle for future Doi Fuchka chapter.',
    category: 'special',
    iconKey: null,
    accentColor: 0xd9c2a6,
    unlockCost: 0,
    usageCost: 0.3,
    starterUnlocked: false,
    playable: false,
    menuBonus: 2.0,
    supportedDishes: ['doi_fuchka'],
    unlockRequirement: {
      type: 'recipe',
      label: 'Unlocks with Doi Fuchka Recipe',
    },
    storyLockNote: 'Unlocks in Chapter 2 · Doi Fuchka Story',
  },
  {
    id: 'boiled_egg',
    name: 'Grated Boiled Egg',
    subtitle: 'Fluffy grated dim topping for specialty plates & future Chotpoti.',
    category: 'special',
    iconKey: null,
    accentColor: 0xe3ba54,
    unlockCost: 0,
    usageCost: 0.28,
    starterUnlocked: false,
    playable: false,
    menuBonus: 1.8,
    supportedDishes: ['classic_fuchka', 'chotpoti'],
    unlockRequirement: {
      type: 'recipe',
      label: 'Unlocks with Chotpoti Recipe',
    },
    storyLockNote: 'Unlocks via Chotpoti Progression',
  },
  {
    id: 'naga_chili',
    name: 'Sylheti Naga Chili',
    subtitle: 'Fiery heirloom chili paste for daredevil spice regulars.',
    category: 'special',
    iconKey: null,
    accentColor: 0xc7483e,
    unlockCost: 0,
    usageCost: 0.22,
    starterUnlocked: false,
    playable: false,
    menuBonus: 2.25,
    supportedDishes: ['classic_fuchka', 'chotpoti'],
    unlockRequirement: {
      type: 'story',
      label: 'Unlocks via Story Progression',
    },
    storyLockNote: 'Unlocks via Story Progression',
  },
  {
    id: 'crisp_cucumber',
    name: 'Crisp Cucumber',
    subtitle: 'Cooling finely diced shosha ribbons for summer specials & Chotpoti.',
    category: 'garnishes',
    iconKey: null,
    accentColor: 0x73a86b,
    unlockCost: 0,
    usageCost: 0.1,
    starterUnlocked: false,
    playable: false,
    menuBonus: 1.0,
    supportedDishes: ['classic_fuchka', 'chotpoti'],
    unlockRequirement: {
      type: 'story',
      label: 'Unlocks via Story Progression',
    },
    storyLockNote: 'Unlocks via Story Progression',
  },
  {
    id: 'fresh_mint',
    name: 'Fresh Mint (Pudina)',
    subtitle: 'Aromatic mint leaves for future herbal pani variations.',
    category: 'special',
    iconKey: null,
    accentColor: 0x4ca372,
    unlockCost: 0,
    usageCost: 0.14,
    starterUnlocked: false,
    playable: false,
    menuBonus: 1.4,
    supportedDishes: ['classic_fuchka'],
    unlockRequirement: {
      type: 'recipe',
      label: 'Unlocks with Pani Variations',
    },
    storyLockNote: 'Unlocks with Mint Pani Recipe',
  },
  {
    id: 'premium_tamarind',
    name: 'Premium Tamarind Blend',
    subtitle: 'Slow-steeped aged tamarind reduction for connoisseur sourness.',
    category: 'special',
    iconKey: null,
    accentColor: 0x8a4526,
    unlockCost: 0,
    usageCost: 0.32,
    starterUnlocked: false,
    playable: false,
    menuBonus: 1.75,
    supportedDishes: ['classic_fuchka', 'chotpoti'],
    unlockRequirement: {
      type: 'festival',
      label: 'Unlocks at Monsoon Food Festival',
    },
    storyLockNote: 'Unlocks at Future Food Festival',
  },
];

export const INGREDIENT_CATALOG_BY_ID: Readonly<
  Record<ShopIngredientId, ShopIngredientDefinition>
> = INGREDIENT_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ShopIngredientId, ShopIngredientDefinition>,
);

export function createInitialUnlockedIngredients(): PlayableIngredientId[] {
  return [...STARTER_UNLOCKED_INGREDIENTS];
}

export function isIngredientUnlocked(
  unlockedIngredients: readonly PlayableIngredientId[],
  id: ShopIngredientId,
): boolean {
  return unlockedIngredients.includes(id as PlayableIngredientId);
}

export function getPurchasableIngredients(): readonly ShopIngredientDefinition[] {
  return INGREDIENT_CATALOG.filter((item) => item.playable && !item.starterUnlocked);
}
