import type { IngredientExpenseType } from '../day/economy';
import type { PlayableIngredientId } from '../shop/shopTypes';

/**
 * Only genuinely growable fresh produce from the existing playable ingredient catalog.
 * Prepared items, dairy, oils, spices, shells, eggs, and jaggery are strictly excluded.
 */
export type GardenCropId =
  | 'cilantro'
  | 'chili'
  | 'onion'
  | 'fresh_mint'
  | 'lime'
  | 'crisp_cucumber';

export type GardenBedStage = 'empty' | 'planted' | 'growing' | 'ready';

export interface GardenCropDefinition {
  readonly id: GardenCropId;
  readonly seedName: string;
  readonly cropName: string;
  readonly banglaAccent: string;
  readonly ingredientId: PlayableIngredientId;
  readonly expenseType: IngredientExpenseType;
  readonly starterCrop: boolean;
  readonly seedPackPrice: number;
  readonly seedsPerPack: number;
  readonly growthDays: number;
  readonly harvestYield: number;
  readonly leafColor: number;
  readonly accentColor: number;
  readonly shortDescription: string;
}

export interface GardenBedExpansionDef {
  readonly targetBedCount: number;
  readonly cost: number;
  readonly title: string;
  readonly description: string;
}

export interface GardenBedState {
  readonly bedIndex: number;
  readonly cropId: GardenCropId | null;
  readonly daysGrown: number;
  readonly growthDays: number;
  readonly plantedDay: number | null;
}

export interface GardenProgressState {
  readonly unlocked: boolean;
  readonly introSeen: boolean;
  readonly unlockedBedCount: number;
  readonly beds: readonly GardenBedState[];
  readonly seedInventory: Readonly<Record<GardenCropId, number>>;
  /**
   * Free-use ingredient credit pool harvested from the Kitchen Garden.
   * When credits > 0 for an ingredient, kitchen usage consumes free credits first.
   * When credits === 0, the ingredient remains indefinitely available at regular cost.
   */
  readonly credits: Readonly<Record<GardenCropId, number>>;
  readonly totalHarvests: number;
  readonly totalCreditsEarned: number;
  readonly totalCreditsUsed: number;
  readonly totalTakaSaved: number;
  readonly lastFeedback: string | null;
}

export interface GardenActionOutcome {
  readonly ok: boolean;
  readonly money: number;
  readonly garden: GardenProgressState;
  readonly message: string;
  readonly harvestedCropId?: GardenCropId;
  readonly harvestedYield?: number;
}

export interface GardenCreditConsumptionResult {
  readonly garden: GardenProgressState;
  readonly unitsRequested: number;
  readonly gardenUnitsUsed: number;
  readonly paidUnits: number;
  readonly grossCost: number;
  readonly savedCost: number;
  readonly chargedCost: number;
}
