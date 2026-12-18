import type { IngredientExpenseType } from '../day/economy';
import { GARDEN_ECONOMY_CONFIG } from '../day/economyConfig';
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
    cost: GARDEN_ECONOMY_CONFIG.bedExpansionCosts[3],
    title: '3rd Courtyard Bed',
    description: 'Build a third timber raised bed for extra herbs & produce.',
  },
  {
    targetBedCount: 4,
    cost: GARDEN_ECONOMY_CONFIG.bedExpansionCosts[4],
    title: '4th Courtyard Bed',
    description: 'Expand into a full four-bed sunlit Bengali kitchen garden.',
  },
];

/**
 * All growable produce crops mapped strictly to existing playable produce ingredients.
 * Economics: each harvest yields ~1.8x–2.1x the per-planting seed cost in Taka savings,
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
    seedPackPrice: GARDEN_ECONOMY_CONFIG.crops.cilantro.seedPackPrice,
    seedsPerPack: GARDEN_ECONOMY_CONFIG.crops.cilantro.seedsPerPack,
    growthDays: GARDEN_ECONOMY_CONFIG.crops.cilantro.growthDays,
    harvestYield: GARDEN_ECONOMY_CONFIG.crops.cilantro.harvestYield,
    leafColor: 0x4f9a43,
    accentColor: 0x7bc660,
    shortDescription: `Fast 1-day herb — yields ${GARDEN_ECONOMY_CONFIG.crops.cilantro.harvestYield} free cilantro portions.`,
  },
  {
    id: 'chili',
    seedName: 'Green Chili Seeds',
    cropName: 'Green Chili',
    banglaAccent: 'Kacha Morich',
    ingredientId: 'chili',
    expenseType: 'chili',
    starterCrop: true,
    seedPackPrice: GARDEN_ECONOMY_CONFIG.crops.chili.seedPackPrice,
    seedsPerPack: GARDEN_ECONOMY_CONFIG.crops.chili.seedsPerPack,
    growthDays: GARDEN_ECONOMY_CONFIG.crops.chili.growthDays,
    harvestYield: GARDEN_ECONOMY_CONFIG.crops.chili.harvestYield,
    leafColor: 0x3b8634,
    accentColor: 0x67b63a,
    shortDescription: `2-day courtyard peppers — yields ${GARDEN_ECONOMY_CONFIG.crops.chili.harvestYield} free chili portions.`,
  },
  {
    id: 'onion',
    seedName: 'Red Onion Bulbs',
    cropName: 'Red Onion',
    banglaAccent: 'Deshi Peyaj',
    ingredientId: 'onion',
    expenseType: 'onion',
    starterCrop: true,
    seedPackPrice: GARDEN_ECONOMY_CONFIG.crops.onion.seedPackPrice,
    seedsPerPack: GARDEN_ECONOMY_CONFIG.crops.onion.seedsPerPack,
    growthDays: GARDEN_ECONOMY_CONFIG.crops.onion.growthDays,
    harvestYield: GARDEN_ECONOMY_CONFIG.crops.onion.harvestYield,
    leafColor: 0x589742,
    accentColor: 0xa44d6c,
    shortDescription: `2-day crisp bulbs — yields ${GARDEN_ECONOMY_CONFIG.crops.onion.harvestYield} free red onion portions.`,
  },
  {
    id: 'fresh_mint',
    seedName: 'Mint Cuttings',
    cropName: 'Fresh Mint',
    banglaAccent: 'Pudina',
    ingredientId: 'fresh_mint',
    expenseType: 'fresh_mint',
    starterCrop: false,
    seedPackPrice: GARDEN_ECONOMY_CONFIG.crops.fresh_mint.seedPackPrice,
    seedsPerPack: GARDEN_ECONOMY_CONFIG.crops.fresh_mint.seedsPerPack,
    growthDays: GARDEN_ECONOMY_CONFIG.crops.fresh_mint.growthDays,
    harvestYield: GARDEN_ECONOMY_CONFIG.crops.fresh_mint.harvestYield,
    leafColor: 0x349b72,
    accentColor: 0x6ad0a4,
    shortDescription: `Fast 1-day pudina — yields ${GARDEN_ECONOMY_CONFIG.crops.fresh_mint.harvestYield} free mint tok infusions.`,
  },
  {
    id: 'lime',
    seedName: 'Kagzi Lime Sapling',
    cropName: 'Fresh Lime',
    banglaAccent: 'Kagzi Lebu',
    ingredientId: 'lime',
    expenseType: 'lime',
    starterCrop: false,
    seedPackPrice: GARDEN_ECONOMY_CONFIG.crops.lime.seedPackPrice,
    seedsPerPack: GARDEN_ECONOMY_CONFIG.crops.lime.seedsPerPack,
    growthDays: GARDEN_ECONOMY_CONFIG.crops.lime.growthDays,
    harvestYield: GARDEN_ECONOMY_CONFIG.crops.lime.harvestYield,
    leafColor: 0x458e35,
    accentColor: 0xb7d93e,
    shortDescription: `3-day citrus harvest — yields ${GARDEN_ECONOMY_CONFIG.crops.lime.harvestYield} free lime squeezes.`,
  },
  {
    id: 'crisp_cucumber',
    seedName: 'Cucumber Seeds',
    cropName: 'Crisp Cucumber',
    banglaAccent: 'Deshi Shosha',
    ingredientId: 'crisp_cucumber',
    expenseType: 'crisp_cucumber',
    starterCrop: false,
    seedPackPrice: GARDEN_ECONOMY_CONFIG.crops.crisp_cucumber.seedPackPrice,
    seedsPerPack: GARDEN_ECONOMY_CONFIG.crops.crisp_cucumber.seedsPerPack,
    growthDays: GARDEN_ECONOMY_CONFIG.crops.crisp_cucumber.growthDays,
    harvestYield: GARDEN_ECONOMY_CONFIG.crops.crisp_cucumber.harvestYield,
    leafColor: 0x469242,
    accentColor: 0x86cb6e,
    shortDescription: `2-day cool vines — yields ${GARDEN_ECONOMY_CONFIG.crops.crisp_cucumber.harvestYield} free Doi platter portions.`,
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
