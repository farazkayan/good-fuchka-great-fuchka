import { SCENE_KEYS } from './constants';
import type {
  CustomerPersonalityId,
  OrderComplexity,
  OrderComplexityClass,
} from './customers/customerPersonalities';
import type {
  CustomerVisitRecord,
  NeighbourhoodPopulationState,
} from './customers/customerTypes';
import type { DailyStats, DayReceiptSummary } from './day/dailyStats';
import type {
  IngredientExpenseType,
  IngredientUsageContext,
} from './day/economy';
import type { GardenCropId, GardenProgressState } from './garden/gardenTypes';
import type { CustomerPatienceState } from './patience/patienceTypes';
import type { PlateState } from './prep/prepState';
import type { DishType, FuchkaOrderSpec } from './prep/recipes';
import type { OrderEvaluationResult } from './prep/recipeEvaluator';
import type {
  DecorationId,
  EquipmentId,
  HelperId,
  KitchenEquipmentId,
  ShopIngredientId,
  ShopProgressState,
  ShopTabId,
  UpgradeId,
} from './shop/shopTypes';
import type { MyPadAppId, MyPadProgressState } from './mypad/mypadTypes';
import type { RestaurantCustomizationState } from './customization/customizationTypes';

export type SceneKey = (typeof SCENE_KEYS)[keyof typeof SCENE_KEYS];

export type RestaurantViewMode = 'counter' | 'prep';

export type DayPhase = 'opening' | 'open' | 'closing' | 'day_end';

export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'ready_to_serve'
  | 'reacting'
  | 'abandoned'
  | 'leaving';

export type DialogueStage =
  | 'initial'
  | 'clarified'
  | 'accepted'
  | 'ready_to_serve'
  | 'reacting'
  | 'abandoned'
  | 'leaving';

export interface RecentOrderHistoryEntry {
  readonly dish: DishType;
  readonly complexity: OrderComplexity;
  readonly orderCategory?: OrderComplexityClass;
  readonly templateKey?: string;
}

export interface CustomerOrder {
  readonly id: number;
  readonly customerId: string;
  readonly customerName: string;
  readonly customerTag: string;
  readonly personalityId?: CustomerPersonalityId;
  readonly complexity?: OrderComplexity;
  readonly orderCategory?: OrderComplexityClass;
  readonly templateKey?: string;
  readonly isUsualOrder?: boolean;
  readonly isReturningCustomer: boolean;
  readonly summary: string;
  readonly requestDialogue: string;
  readonly clarificationDialogue: string;
  readonly waitingDialogue: string;
  readonly readyDialogue: string;
  readonly spec: FuchkaOrderSpec;
}

export interface RestaurantState {
  readonly dayPhase: DayPhase;
  readonly isPaused: boolean;
  readonly activeView: RestaurantViewMode;
  readonly targetView: RestaurantViewMode;
  readonly orderStatus: OrderStatus;
  readonly dialogueStage: DialogueStage;
  readonly isTransitioning: boolean;
  readonly dayNumber: number;
  readonly clockMinutes: number;
  readonly timeLabel: string;
  readonly isClosingTimeReached: boolean;
  readonly customerHappiness: number;
  readonly customerPatience: CustomerPatienceState;
  readonly upgradePatienceDecayMultiplier: number;
  readonly abandonmentDialogue: string | null;
  readonly money: number;
  readonly completedOrderCount: number;
  readonly totalOrdersCompleted: number;
  readonly activeOrder: CustomerOrder;
  readonly preparedPlate: PlateState | null;
  readonly evaluation: OrderEvaluationResult | null;
  readonly orderEvaluated: boolean;
  readonly lastPayout: number | null;
  readonly dailyStats: DailyStats;
  readonly customerRecords: Readonly<Record<string, CustomerVisitRecord>>;
  readonly neighbourhoodState?: NeighbourhoodPopulationState;
  readonly recentCustomerIds: readonly string[];
  /** Every customer ID who has already appeared during the current `dayNumber` (prevents same-day repeats). */
  readonly todayCustomerIds?: readonly string[];
  readonly recentOrderHistory?: readonly RecentOrderHistoryEntry[];
  readonly unlocks: readonly string[];
  readonly soundEnabled: boolean;
  readonly shopProgress: ShopProgressState;
  readonly isShopOpen: boolean;
  readonly activeShopTab: ShopTabId;
  readonly lastCompletedDayReceipt: DayReceiptSummary | null;
  readonly lastShopFeedback: string | null;
  readonly mypadProgress: MyPadProgressState;
  readonly gardenProgress: GardenProgressState;
  readonly restaurantCustomization: RestaurantCustomizationState;
  readonly recentPrepActionIds: readonly string[];
}

export type RestaurantAction =
  | { readonly type: 'FINISH_DAY_OPENING' }
  | { readonly type: 'SET_PAUSED'; readonly paused: boolean }
  | {
      readonly type: 'TICK_CLOCK';
      readonly deltaMs: number;
      readonly speedMultiplier?: number;
    }
  | {
      readonly type: 'TICK_PATIENCE';
      readonly deltaMs: number;
      readonly speedMultiplier?: number;
    }
  | { readonly type: 'ABANDON_ORDER' }
  | {
      readonly type: 'RECORD_INGREDIENT_COST';
      readonly ingredient: IngredientExpenseType;
      readonly quantity?: number;
      readonly usageContext?: IngredientUsageContext;
      readonly actionId?: string;
    }
  | { readonly type: 'CLARIFY_ORDER' }
  | { readonly type: 'ACCEPT_ORDER' }
  | { readonly type: 'OPEN_PREP' }
  | { readonly type: 'RETURN_TO_COUNTER' }
  | { readonly type: 'BRING_PLATE_TO_COUNTER'; readonly plate: PlateState }
  | { readonly type: 'HANDOFF_PLATE' }
  | { readonly type: 'BEGIN_CUSTOMER_LEAVE' }
  | { readonly type: 'SPAWN_NEXT_CUSTOMER'; readonly random?: () => number }
  | { readonly type: 'CLOSE_RESTAURANT_EARLY' }
  | { readonly type: 'FINALIZE_DAY_END' }
  | { readonly type: 'OPEN_AFTER_HOURS_SHOP'; readonly tab?: ShopTabId }
  | { readonly type: 'SET_SHOP_TAB'; readonly tab: ShopTabId }
  | { readonly type: 'PURCHASE_UPGRADE'; readonly upgradeId: UpgradeId }
  | { readonly type: 'PURCHASE_HELPER'; readonly helperId: HelperId }
  | { readonly type: 'TOGGLE_HELPER'; readonly helperId: HelperId }
  | {
      readonly type: 'PURCHASE_KITCHEN_EQUIPMENT';
      readonly equipmentId: KitchenEquipmentId;
    }
  | {
      readonly type: 'PURCHASE_INGREDIENT';
      readonly ingredientId: ShopIngredientId;
    }
  | {
      readonly type: 'PURCHASE_DECORATION';
      readonly decorationId: DecorationId;
    }
  | {
      readonly type: 'EQUIP_DECORATION';
      readonly decorationId: DecorationId;
    }
  | { readonly type: 'REPAIR_EQUIPMENT'; readonly equipmentId: EquipmentId }
  | { readonly type: 'START_NEXT_DAY'; readonly random?: () => number }
  | { readonly type: 'CLAIM_DAILY_GOAL'; readonly goalId: string }
  | { readonly type: 'CLAIM_ACHIEVEMENT'; readonly achievementId: string }
  | { readonly type: 'MARK_MYPAD_APP_SEEN'; readonly app: MyPadAppId }
  | { readonly type: 'MARK_GARDEN_INTRO_SEEN' }
  | { readonly type: 'BUY_GARDEN_SEED_PACK'; readonly cropId: GardenCropId }
  | {
      readonly type: 'PLANT_GARDEN_CROP';
      readonly bedIndex: number;
      readonly cropId: GardenCropId;
    }
  | { readonly type: 'HARVEST_GARDEN_BED'; readonly bedIndex: number }
  | { readonly type: 'EXPAND_GARDEN_BED' }
  | { readonly type: 'COMPLETE_TRANSITION' };

export type AppDomState = 'boot' | 'preload' | 'title' | 'playing';
export type AppDomScene = 'boot' | 'preload' | 'menu' | 'restaurant';
