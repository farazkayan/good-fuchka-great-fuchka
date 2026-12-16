import type { IngredientExpenseType } from '../day/economy';
import type {
  GardenBedExpansionDef,
  GardenCropDefinition,
  GardenCropId,
} from './gardenTypes';

/** Day on which the optional Kitchen Garden permanently unlocks. */
export const GARDEN_UNLOCK_DAY = 10;

/** Number of usable raised garden beds provided when the garden unlocks. */
export const INITIAL_GARDEN_BEDS = 2;

/** Maximum total garden beds available via optional garden-bed expansions. */
export const MAX_GARDEN_BEDS = 4;

/**
 * Optional garden-specific bed expansion upgrades purchased with Taka.
 * Kept separate from kitchen equipment upgrades.
 */
export const GARDEN_BED_EXPANSIONS: readonly GardenBedExpansionDef[] = [
  {
    targetBedCount: 3,
    cost: 24.0,
    title: '3rd Courtyard Bed',
    description: 'Build a third timber raised bed for extra herbs & produce.',
  },
  {
    targetBedCount: 4,
    cost: 38.0,
    title: '4th Courtyard Bed',
    description: 'Expand into a full four-bed sunlit Bengali kitchen garden.',
  },
];

/**
 * All growable produce crops mapped strictly to existing playable produce ingredients.
 * Economics: each harvest yields ~2x the per-planting seed cost in Taka savings,
 * rewarding steady gardening without breaking the core restaurant economy.
 */
export const GARDEN_CROP_CATALOG: readonly GardenCropDefinition[] = [
  {
    id: 'cilantro',
    seedName: 'Cilantro Seeds',
    cropName: 'Fresh Cilantro',
    banglaAccent: 'Dhonepata',
    ingredientId: 'cilantro',
    expenseType: 'cilantro',
    starterCrop: true,
    seedPackPrice: 2.0,
    seedsPerPack: 2,
    growthDays: 1,
    harvestYield: 28,
    leafColor: 0x4f9a43,
    accentColor: 0x7bc660,
    shortDescription: 'Fast 1-day herb — yields 28 free cilantro portions.',
  },
  {
    id: 'chili',
    seedName: 'Green Chili Seeds',
    cropName: 'Green Chili',
    banglaAccent: 'Kacha Morich',
    ingredientId: 'chili',
    expenseType: 'chili',
    starterCrop: true,
    seedPackPrice: 2.2,
    seedsPerPack: 2,
    growthDays: 2,
    harvestYield: 32,
    leafColor: 0x3b8634,
    accentColor: 0x67b63a,
    shortDescription: '2-day courtyard peppers — yields 32 free chili portions.',
  },
  {
    id: 'onion',
    seedName: 'Red Onion Bulbs',
    cropName: 'Red Onion',
    banglaAccent: 'Deshi Peyaj',
    ingredientId: 'onion',
    expenseType: 'onion',
    starterCrop: true,
    seedPackPrice: 2.4,
    seedsPerPack: 2,
    growthDays: 2,
    harvestYield: 35,
    leafColor: 0x589742,
    accentColor: 0xa44d6c,
    shortDescription: '2-day crisp bulbs — yields 35 free red onion portions.',
  },
  {
    id: 'fresh_mint',
    seedName: 'Mint Cuttings',
    cropName: 'Fresh Mint',
    banglaAccent: 'Pudina',
    ingredientId: 'fresh_mint',
    expenseType: 'fresh_mint',
    starterCrop: false,
    seedPackPrice: 2.6,
    seedsPerPack: 2,
    growthDays: 1,
    harvestYield: 18,
    leafColor: 0x349b72,
    accentColor: 0x6ad0a4,
    shortDescription: 'Fast 1-day pudina — yields 18 free mint tok infusions.',
  },
  {
    id: 'lime',
    seedName: 'Kagzi Lime Sapling',
    cropName: 'Fresh Lime',
    banglaAccent: 'Kagzi Lebu',
    ingredientId: 'lime',
    expenseType: 'lime',
    starterCrop: false,
    seedPackPrice: 2.8,
    seedsPerPack: 2,
    growthDays: 3,
    harvestYield: 26,
    leafColor: 0x458e35,
    accentColor: 0xb7d93e,
    shortDescription: '3-day citrus harvest — yields 26 free lime squeezes.',
  },
  {
    id: 'crisp_cucumber',
    seedName: 'Cucumber Seeds',
    cropName: 'Crisp Cucumber',
    banglaAccent: 'Deshi Shosha',
    ingredientId: 'crisp_cucumber',
    expenseType: 'crisp_cucumber',
    starterCrop: false,
    seedPackPrice: 2.8,
    seedsPerPack: 2,
    growthDays: 2,
    harvestYield: 22,
    leafColor: 0x469242,
    accentColor: 0x86cb6e,
    shortDescription: '2-day cool vines — yields 22 free Doi platter portions.',
  },
];

export const GARDEN_CROP_IDS: readonly GardenCropId[] = GARDEN_CROP_CATALOG.map(
  (c) => c.id,
);

export const GARDEN_CROP_BY_ID: Readonly<Record<GardenCropId, GardenCropDefinition>> =
  Object.fromEntries(
    GARDEN_CROP_CATALOG.map((crop) => [crop.id, crop]),
  ) as Record<GardenCropId, GardenCropDefinition>;

const EXPENSE_TO_CROP_ID: Partial<Record<IngredientExpenseType, GardenCropId>> = {
  cilantro: 'cilantro',
  chili: 'chili',
  onion: 'onion',
  fresh_mint: 'fresh_mint',
  lime: 'lime',
  crisp_cucumber: 'crisp_cucumber',
};

export function expenseTypeToGardenCropId(
  ingredient: IngredientExpenseType,
): GardenCropId | null {
  return EXPENSE_TO_CROP_ID[ingredient] ?? null;
}

export function isGardenCropId(value: unknown): value is GardenCropId {
  return typeof value === 'string' && value in GARDEN_CROP_BY_ID;
}

export function getNextBedExpansion(
  currentBedCount: number,
): GardenBedExpansionDef | null {
  return (
    GARDEN_BED_EXPANSIONS.find((exp) => exp.targetBedCount === currentBedCount + 1) ??
    null
  );
}
