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

export type UpgradeCategory = 'restaurant' | 'tools';

export type UpgradeId =
  | 'extended_hours'
  | 'customer_service'
  | 'prep_station'
  | 'ingredient_storage'
  | 'serving_counter'
  | 'customer_capacity'
  | 'filling_dispenser';

export type HelperId =
  | 'shell_prep_helper'
  | 'aloo_chola_helper'
  | 'onion_helper'
  | 'cilantro_helper'
  | 'chili_helper'
  | 'tok_pour_helper'
  | 'boiled_egg_helper'
  | 'doi_application_helper'
  | 'sev_bhujia_helper'
  | 'crisp_cucumber_helper';

export interface HelperDefinition {
  readonly id: HelperId;
  readonly name: string;
  readonly shortName: string;
  readonly shortDescription: string;
  readonly effectLabel: string;
  readonly iconKey: AssetKey;
  readonly accentColor: number;
  readonly cost: number;
  readonly associatedTool: PlayableIngredientId;
  readonly dishScope: 'shared' | 'classic_fuchka' | 'doi_fuchka';
  readonly unlockRequirement?: ShopUnlockRequirement;
}

export type KitchenEquipmentId =
  | 'shell_staging_rack'
  | 'filling_station'
  | 'tok_dispenser'
  | 'garnish_board'
  | 'doi_chiller';

export interface KitchenEquipmentLevelTier {
  readonly level: 1 | 2 | 3;
  readonly name: string;
  readonly cost: number;
  readonly effectLabel: string;
  readonly shortBadge: string;
}

export interface KitchenEquipmentDefinition {
  readonly id: KitchenEquipmentId;
  readonly name: string;
  readonly shortDescription: string;
  readonly accentColor: number;
  readonly stationArea: 'shells' | 'filling' | 'tok' | 'garnish' | 'doi';
  readonly unlockRequirement?: ShopUnlockRequirement;
  readonly levels: readonly KitchenEquipmentLevelTier[];
}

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
  | 'black_salt'
  | 'boiled_egg'
  | 'mustard_oil'
  | 'lime'
  | 'fresh_mint'
  | 'khejur_gur'
  | 'naga_chili'
  | 'sweet_yogurt'
  | 'tamarind_chutney'
  | 'sev_bhujia'
  | 'crisp_cucumber';

export type FutureStoryIngredientId = 'premium_tamarind';

export type ShopIngredientId = PlayableIngredientId | FutureStoryIngredientId;

export interface FlavourProfile {
  /** Heat intensity (0–5): green chili, mustard oil pungency, Sylheti Naga chili. */
  readonly heat: number;
  /** Tanginess / sourness (0–5): tamarind tok, tamarind chutney, fresh lebu lime, bit lobon. */
  readonly tang: number;
  /** Herbal / bright freshness (0–5): cilantro, crisp cucumber, fresh pudina mint, lime zest. */
  readonly freshness: number;
  /** Natural sweetness (0–5): sweet doi, khejur gur date molasses, sweet chutney. */
  readonly sweetness: number;
  /** Savory depth & body (0–5): chilled sweet doi, grated dim egg, sev crunch, bhaja masala. */
  readonly richness: number;
}

export type IngredientPrepTarget = 'base' | 'shell' | 'katori' | 'platter';

export type SupportedDishType = 'classic_fuchka' | 'doi_fuchka' | 'chotpoti';

export type UnlockTriggerType =
  | 'day'
  | 'dish'
  | 'ingredient'
  | 'recipe'
  | 'story'
  | 'festival';

export interface ShopUnlockRequirement {
  readonly type: UnlockTriggerType;
  readonly minDay?: number;
  readonly requiresDish?: 'doi_fuchka';
  readonly requiresIngredient?: PlayableIngredientId;
  readonly label: string;
}

export type DecorationCollectionId =
  | 'maple_row_modern'
  | 'dhaka_heritage'
  | 'after_rain';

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
  | 'interior_forest_tile'
  | 'interior_botanical_print'
  | 'counter_default'
  | 'counter_brass_tip_jar'
  | 'counter_jamdani_runner'
  | 'counter_forest_runner'
  | 'counter_slate_runner'
  | 'kitchen_default'
  | 'kitchen_terracotta_mat'
  | 'kitchen_brass_tok_pot'
  | 'kitchen_forest_mat'
  | 'kitchen_slate_mat'
  | 'exterior_default'
  | 'exterior_warm_lanterns'
  | 'exterior_brass_globes'
  | 'exterior_rain_planters'
  | 'tabletop_default'
  | 'tabletop_brass_thali'
  | 'tabletop_flower_vase'
  | 'tabletop_potted_herbs'
  | 'tabletop_table_candles';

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
  readonly category:
    | 'upgrade'
    | 'helper'
    | 'kitchen_equipment'
    | 'ingredient'
    | 'decoration'
    | 'repair';
  readonly itemId: string;
  readonly label: string;
  readonly amount: number;
}

export interface ShopProgressState {
  readonly upgradeLevels: Readonly<Record<UpgradeId, number>>;
  readonly ownedHelpers?: readonly HelperId[];
  readonly enabledHelpers?: readonly HelperId[];
  readonly kitchenEquipmentLevels?: Readonly<Record<KitchenEquipmentId, number>>;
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
  readonly category: UpgradeCategory;
  readonly name: string;
  readonly shortDescription: string;
  readonly iconKey: AssetKey;
  readonly accentColor: number;
  readonly unlockRequirement?: ShopUnlockRequirement;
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
  /** Dishes that can use this ingredient (enables clean future Doi Fuchka & Chotpoti expansion). */
  readonly supportedDishes?: readonly SupportedDishType[];
  /** Staged culinary progression tier (0 = starter, 1–4 = unlock progression stages). */
  readonly progressionStage?: 0 | 1 | 2 | 3 | 4;
  /** Where this ingredient is applied during fuchka preparation. */
  readonly prepTarget?: IngredientPrepTarget;
  /** Culinary flavour contribution across the 5 Bengali fuchka flavour axes. */
  readonly flavourProfile?: FlavourProfile;
  /** Signature recipe unlocked in the Recipe Book when this ingredient is owned. */
  readonly recipeUnlockName?: string;
  /** Optional major menu dish permanently unlocked when purchasing this item. */
  readonly unlocksDish?: 'doi_fuchka';
  /** Optional companion ingredients auto-granted together with this unlock (e.g. chutney with Sweet Doi). */
  readonly bundledIngredients?: readonly PlayableIngredientId[];
  readonly unlockRequirement?: ShopUnlockRequirement;
  readonly storyLockNote?: string;
}

export interface DecorationDefinition {
  readonly id: DecorationId;
  readonly name: string;
  readonly description: string;
  readonly category: DecorationCategory;
  readonly collection: DecorationCollectionId;
  readonly cost: number;
  readonly previewKey: AssetKey | null;
  readonly accentColor: number;
  readonly isDefault: boolean;
  readonly unlockRequirement?: ShopUnlockRequirement;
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
  /** Animation duration multiplier for manual prep actions (1.0 down to 0.72). */
  readonly prepSpeedMultiplier: number;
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
    | 'locked'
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
