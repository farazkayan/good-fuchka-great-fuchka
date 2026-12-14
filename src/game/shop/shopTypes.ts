import type { AssetKey } from '../assets/assetManifest';
import type { DailyStats } from '../day/dailyStats';

/**
 * The five After-Hours Restaurant Management sections.
 * Note: Intentionally excludes any Garden system.
 */
export type ShopTabId =
  | 'results'
  | 'upgrades'
  | 'ingredients'
  | 'decorations'
  | 'repairs';

export const SHOP_TABS: readonly {
  readonly id: ShopTabId;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { id: 'results', label: 'Results', shortLabel: 'Results' },
  { id: 'upgrades', label: 'Upgrades', shortLabel: 'Upgrades' },
  { id: 'ingredients', label: 'Ingredients', shortLabel: 'Ingredients' },
  { id: 'decorations', label: 'Decorations', shortLabel: 'Decor' },
  { id: 'repairs', label: 'Repairs', shortLabel: 'Repairs' },
];

export type UpgradeId =
  | 'extended_hours'
  | 'customer_service'
  | 'prep_station'
  | 'ingredient_storage'
  | 'serving_counter'
  | 'customer_capacity'
  | 'filling_dispenser';

export type ShopIngredientCategory =
  | 'fuchka'
  | 'garnishes'
  | 'seasonings'
  | 'special';

export type PlayableIngredientId =
  | 'shells'
  | 'aloo_chola'
  | 'onion'
  | 'cilantro'
  | 'chili'
  | 'tamarind_tok'
  | 'bhaja_masala'
  | 'black_salt';

export type FutureStoryIngredientId =
  | 'sweet_yogurt'
  | 'boiled_egg'
  | 'naga_chili'
  | 'crisp_cucumber';

export type ShopIngredientId = PlayableIngredientId | FutureStoryIngredientId;

export type DecorationCategory =
  | 'interior'
  | 'counter'
  | 'kitchen'
  | 'exterior'
  | 'tabletop';

export type DecorationId =
  | 'interior_default'
  | 'interior_rickshaw_frame'
  | 'interior_marigold_garland'
  | 'counter_default'
  | 'counter_brass_tip_jar'
  | 'counter_jamdani_runner'
  | 'kitchen_default'
  | 'kitchen_terracotta_mat'
  | 'kitchen_brass_tok_pot'
  | 'exterior_default'
  | 'exterior_warm_lanterns'
  | 'tabletop_default'
  | 'tabletop_brass_thali'
  | 'tabletop_flower_vase';

export type EquipmentId =
  | 'ingredient_cooler'
  | 'prep_station_unit'
  | 'serving_counter_unit';

export interface EquipmentConditionEntry {
  readonly id: EquipmentId;
  /** Condition percentage from 0 to 100. Needs repair below 50. */
  readonly condition: number;
  readonly totalRepairs: number;
}

export interface ShopTransactionRecord {
  readonly id: string;
  readonly dayNumber: number;
  readonly category: 'upgrade' | 'ingredient' | 'decoration' | 'repair';
  readonly itemId: string;
  readonly label: string;
  readonly amount: number;
}

export interface ShopProgressState {
  readonly upgradeLevels: Readonly<Record<UpgradeId, number>>;
  readonly unlockedIngredients: readonly PlayableIngredientId[];
  readonly ownedDecorations: readonly DecorationId[];
  readonly equippedDecorations: Readonly<Record<DecorationCategory, DecorationId>>;
  readonly equipment: Readonly<Record<EquipmentId, EquipmentConditionEntry>>;
  readonly transactions: readonly ShopTransactionRecord[];
}

export interface UpgradeLevelTier {
  readonly level: number;
  readonly cost: number;
  readonly effectLabel: string;
}

export interface UpgradeDefinition {
  readonly id: UpgradeId;
  readonly name: string;
  readonly shortDescription: string;
  readonly iconKey: AssetKey;
  readonly accentColor: number;
  readonly levels: readonly UpgradeLevelTier[];
}

export interface ShopIngredientDefinition {
  readonly id: ShopIngredientId;
  readonly name: string;
  readonly subtitle: string;
  readonly category: ShopIngredientCategory;
  readonly iconKey: AssetKey | null;
  readonly accentColor: number;
  readonly unlockCost: number;
  readonly usageCost: number;
  readonly starterUnlocked: boolean;
  /** True only if fully implemented in gameplay (prep station + orders + scoring). */
  readonly playable: boolean;
  /** Optional menu value bonus when requested & served accurately. */
  readonly menuBonus: number;
  readonly storyLockNote?: string;
}

export interface DecorationDefinition {
  readonly id: DecorationId;
  readonly name: string;
  readonly description: string;
  readonly category: DecorationCategory;
  readonly cost: number;
  readonly previewKey: AssetKey | null;
  readonly accentColor: number;
  readonly isDefault: boolean;
}

export interface EquipmentDefinition {
  readonly id: EquipmentId;
  readonly name: string;
  readonly iconKey: AssetKey;
  readonly repairCost: number;
  readonly healthyDescription: string;
  readonly wornIssueTitle: string;
  readonly wornConsequence: string;
}

export interface DerivedUpgradeModifiers {
  /** Extra operating minutes past 9:00 PM (0, 60, 120, or 180). */
  readonly extraShiftMinutes: number;
  /** Patience decay multiplier (1.0 down to 0.68). */
  readonly patienceDecayMultiplier: number;
  /** Multiplier applied to per-use ingredient supply expenses. */
  readonly ingredientCostMultiplier: number;
  /** Extra discount multiplier on Aloo & Chola filling scoop cost. */
  readonly fillingCostMultiplier: number;
  /** Extra Taka earned per well-filled fuchka plate from precision scoop upgrade. */
  readonly fillingBonusPerPlate: number;
  /** Shell/garnish snap radius in PrepView (px). */
  readonly prepSnapRadiusPx: number;
  /** Extra customer handoff drop radius on serving counter (px). */
  readonly counterHandoffBonusPx: number;
  /** Hospitality tip bonus ratio (+0.0, +0.10, +0.20, offset by worn counter penalty). */
  readonly tipBonusRatio: number;
  /** Multiplier on doorway turnaround delay (lower = faster customer arrivals). */
  readonly doorwayTurnaroundMultiplier: number;
  /** Weight bonus for high-tip regulars/foodies. */
  readonly foodieSpawnBonus: number;
}

export interface ShopActionOutcome {
  readonly ok: boolean;
  readonly reason?:
    | 'insufficient_funds'
    | 'already_owned'
    | 'max_level'
    | 'not_purchasable'
    | 'not_owned'
    | 'not_needed'
    | 'unknown_item';
  readonly message: string;
  readonly money: number;
  readonly shopProgress: ShopProgressState;
}

/**
 * Frozen financial snapshot captured when a restaurant day ends.
 * Never mutated by post-day purchases in the After-Hours Shop.
 */
export type CompletedDayReceipt = DailyStats;
