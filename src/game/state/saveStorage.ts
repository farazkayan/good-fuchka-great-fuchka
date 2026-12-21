import {
  DEFAULT_NEIGHBOURHOOD_WORLD_SEED,
  createInitialNeighbourhoodState,
  type ArchivedLegacyCustomerRecord,
  type CustomerVisitRecord,
  type NeighbourhoodPopulationState,
} from '../customers/customerTypes';
import { isCanonicalFaceId } from '../customers/canonicalRosterData';
import { normalizeDailyStats, type DailyStats } from '../day/dailyStats';
import { STARTING_BALANCE, roundCurrency } from '../day/economy';
import {
  advanceGardenGrowthForNewDay,
  createInitialGardenState,
  sanitizeGardenProgress,
} from '../garden/gardenManager';
import type { GardenProgressState } from '../garden/gardenTypes';
import type { CustomerPatienceState } from '../patience/patienceTypes';
import {
  createEmptyPlateState,
  type PlateState,
  type ShellSlotState,
} from '../prep/prepState';
import type { OrderEvaluationResult } from '../prep/recipeEvaluator';
import {
  DECORATION_CATALOG_BY_ID,
  DECORATION_CATEGORIES,
  createInitialEquippedDecorations,
  createInitialOwnedDecorations,
} from '../shop/decorationCatalog';
import {
  EQUIPMENT_CATALOG,
  createInitialEquipmentState,
} from '../shop/equipmentManager';
import {
  HELPER_CATALOG_BY_ID,
  migrateLegacyEquipmentToHelpers,
} from '../shop/helperCatalog';
import {
  INGREDIENT_CATALOG_BY_ID,
  STARTER_UNLOCKED_INGREDIENTS,
} from '../shop/ingredientCatalog';
import {
  KITCHEN_EQUIPMENT_CATALOG,
  createInitialKitchenEquipmentLevels,
  getKitchenEquipmentMaxLevel,
} from '../shop/kitchenEquipmentCatalog';
import { createInitialShopProgress } from '../shop/shopManager';
import type {
  DecorationCategory,
  DecorationId,
  EquipmentConditionEntry,
  EquipmentId,
  HelperId,
  KitchenEquipmentId,
  PlayableIngredientId,
  ShopProgressState,
  ShopTransactionRecord,
  UpgradeId,
} from '../shop/shopTypes';
import {
  UPGRADE_CATALOG,
  createInitialUpgradeLevels,
  getUpgradeMaxLevel,
} from '../shop/upgradeCatalog';
import type {
  CustomerOrder,
  DialogueStage,
  OrderStatus,
  RestaurantViewMode,
} from '../types';
import {
  createInitialMyPadProgress,
  sanitizeMyPadProgress,
} from '../mypad/mypadManager';
import type { MyPadProgressState } from '../mypad/mypadTypes';
import {
  createInitialCustomizationState,
  sanitizeCustomizationState,
} from '../customization/customizationManager';
import type { RestaurantCustomizationState } from '../customization/customizationTypes';
import {
  createDefaultUserSettings,
  sanitizeUserSettings,
  type UserSettings,
} from './userSettings';

export const SAVE_STORAGE_KEY = 'gfgf_restaurant_save_v1';
export const SAVE_SCHEMA_VERSION = 6;

export type SavedSettings = UserSettings;

export interface ActiveShiftSnapshot {
  readonly snapshotVersion: number;
  readonly savedAtIso: string;
  readonly dayNumber: number;
  readonly clockMinutes: number;
  readonly isClosingTimeReached: boolean;
  readonly activeView: RestaurantViewMode;
  readonly orderStatus: OrderStatus;
  readonly dialogueStage: DialogueStage;
  readonly activeOrder: CustomerOrder;
  readonly customerPatience: CustomerPatienceState;
  readonly livePrepPlate: PlateState;
  readonly preparedPlate: PlateState | null;
  readonly evaluation: OrderEvaluationResult | null;
  readonly orderEvaluated: boolean;
  readonly lastPayout: number | null;
  readonly completedOrderCount: number;
  readonly completedOrderIds: readonly number[];
  readonly recentCustomerIds: readonly string[];
  readonly todayCustomerIds?: readonly string[];
  readonly dailyStats: DailyStats;
}

export interface SaveGameData {
  readonly version: number;
  readonly dayNumber: number;
  readonly money: number;
  readonly customerHappiness: number;
  readonly totalOrdersCompleted: number;
  readonly customerRecords: Readonly<Record<string, CustomerVisitRecord>>;
  /** Read-only archived visit records migrated from retired pre-overhaul IDs (`clara`..`liam`, `sig_*`, `res_*`). */
  readonly legacyCustomerRecords?: Readonly<
    Record<string, ArchivedLegacyCustomerRecord>
  >;
  readonly unlocks: readonly string[];
  readonly settings: SavedSettings;
  /**
   * True when the player finished `dayNumber` and is currently viewing its receipt or after-hours shop.
   * Prevents double-settling or replaying an already-settled day on refresh.
   */
  readonly pendingNextDay: boolean;
  readonly shopProgress?: ShopProgressState;
  readonly mypadProgress?: MyPadProgressState;
  readonly gardenProgress?: GardenProgressState;
  readonly restaurantCustomization?: RestaurantCustomizationState;
  readonly neighbourhoodState?: NeighbourhoodPopulationState;
  /**
   * Complete serializable snapshot of an unfinished shift (Save & Return Home / auto-save on tab hide).
   * Cleared cleanly when the shift ends (normally or via Close Restaurant Early).
   */
  readonly activeShiftSnapshot?: ActiveShiftSnapshot | null;
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageAdapter | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createDefaultSaveData(): SaveGameData {
  return {
    version: SAVE_SCHEMA_VERSION,
    dayNumber: 1,
    money: STARTING_BALANCE,
    customerHappiness: 100,
    totalOrdersCompleted: 0,
    customerRecords: {},
    unlocks: ['classic_fuchka'],
    settings: createDefaultUserSettings(),
    pendingNextDay: false,
    shopProgress: createInitialShopProgress(),
    mypadProgress: createInitialMyPadProgress(1, 0),
    gardenProgress: createInitialGardenState(1),
    restaurantCustomization: createInitialCustomizationState(),
    neighbourhoodState: createInitialNeighbourhoodState(),
    activeShiftSnapshot: null,
  };
}

export function sanitizeNeighbourhoodState(
  raw: unknown,
  _customerRecords?: Readonly<Record<string, CustomerVisitRecord>>,
): NeighbourhoodPopulationState {
  const defaults = createInitialNeighbourhoodState();
  const parsed =
    raw && typeof raw === 'object'
      ? (raw as Partial<NeighbourhoodPopulationState>)
      : {};

  const worldSeed =
    typeof parsed.worldSeed === 'string' && parsed.worldSeed.trim().length > 0
      ? parsed.worldSeed.slice(0, 64)
      : DEFAULT_NEIGHBOURHOOD_WORLD_SEED;

  return {
    worldSeed,
    nextDynamicResidentSeq: defaults.nextDynamicResidentSeq,
    discoveredDynamicResidentIds: [],
  };
}

function sanitizePlateState(raw: unknown): PlateState {
  const empty = createEmptyPlateState();
  if (!raw || typeof raw !== 'object') return empty;
  const candidate = raw as Partial<PlateState>;
  if (!Array.isArray(candidate.slots)) return empty;

  const slots: ShellSlotState[] = empty.slots.map((defaultSlot, idx) => {
    const rawSlot = candidate.slots?.[idx] as Partial<ShellSlotState> | undefined;
    if (!rawSlot || typeof rawSlot !== 'object') return defaultSlot;
    const stage =
      rawSlot.stage === 'whole' ||
      rawSlot.stage === 'cracked' ||
      rawSlot.stage === 'filled'
        ? rawSlot.stage
        : 'empty';
    const chiliLevel =
      rawSlot.chiliLevel === 1 || rawSlot.chiliLevel === 2 ? rawSlot.chiliLevel : 0;
    return {
      index: idx,
      stage,
      hasOnion: Boolean(rawSlot.hasOnion),
      hasCilantro: Boolean(rawSlot.hasCilantro),
      chiliLevel,
      hasBhajaMasala: Boolean(rawSlot.hasBhajaMasala),
      hasBlackSalt: Boolean(rawSlot.hasBlackSalt),
      hasEgg: Boolean(rawSlot.hasEgg),
      hasMustardOil: Boolean(rawSlot.hasMustardOil),
      hasNagaChili: Boolean(rawSlot.hasNagaChili),
    };
  });

  const tokLevel =
    candidate.tokLevel === 1 || candidate.tokLevel === 2 ? candidate.tokLevel : 0;
  const rawAdditions = candidate.tokAdditions;
  const dishType =
    candidate.dishType === 'doi_fuchka' ? 'doi_fuchka' : 'classic_fuchka';
  const doiLevel =
    candidate.doiLevel === 1 || candidate.doiLevel === 2 ? candidate.doiLevel : 0;
  const chutneyLevel =
    candidate.chutneyLevel === 1 || candidate.chutneyLevel === 2
      ? candidate.chutneyLevel
      : 0;
  const rawToppings = candidate.platterToppings;
  const platterChili =
    rawToppings?.chiliLevel === 1 || rawToppings?.chiliLevel === 2
      ? rawToppings.chiliLevel
      : 0;

  return {
    hasPlate: Boolean(candidate.hasPlate),
    dishType,
    slots,
    tokLevel,
    tokAdditions: {
      hasLime: Boolean(rawAdditions?.hasLime),
      hasMint: Boolean(rawAdditions?.hasMint),
      hasKhejurGur: Boolean(rawAdditions?.hasKhejurGur),
    },
    doiLevel,
    chutneyLevel,
    platterToppings: {
      hasOnion: Boolean(rawToppings?.hasOnion),
      hasCilantro: Boolean(rawToppings?.hasCilantro),
      chiliLevel: platterChili,
      hasBhajaMasala: Boolean(rawToppings?.hasBhajaMasala),
      hasBlackSalt: Boolean(rawToppings?.hasBlackSalt),
      hasSev: Boolean(rawToppings?.hasSev),
      hasCucumber: Boolean(rawToppings?.hasCucumber),
    },
  };
}

function sanitizeActiveShiftSnapshot(raw: unknown): ActiveShiftSnapshot | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const snap = raw as Partial<ActiveShiftSnapshot>;
  if (
    typeof snap.dayNumber !== 'number' ||
    !Number.isFinite(snap.dayNumber) ||
    typeof snap.clockMinutes !== 'number' ||
    !Number.isFinite(snap.clockMinutes) ||
    !snap.activeOrder ||
    typeof snap.activeOrder !== 'object' ||
    typeof snap.activeOrder.id !== 'number' ||
    typeof snap.activeOrder.customerId !== 'string' ||
    !isCanonicalFaceId(snap.activeOrder.customerId) ||
    !snap.customerPatience ||
    typeof snap.customerPatience !== 'object' ||
    !snap.livePrepPlate ||
    typeof snap.livePrepPlate !== 'object' ||
    !Array.isArray(snap.livePrepPlate.slots) ||
    !snap.dailyStats ||
    typeof snap.dailyStats !== 'object'
  ) {
    return null;
  }

  const validViews: readonly RestaurantViewMode[] = ['counter', 'prep'];
  const activeView: RestaurantViewMode = validViews.includes(
    snap.activeView as RestaurantViewMode,
  )
    ? (snap.activeView as RestaurantViewMode)
    : 'counter';

  const validStatuses: readonly OrderStatus[] = [
    'pending',
    'accepted',
    'ready_to_serve',
    'reacting',
    'abandoned',
    'leaving',
  ];
  const orderStatus: OrderStatus = validStatuses.includes(
    snap.orderStatus as OrderStatus,
  )
    ? (snap.orderStatus as OrderStatus)
    : 'pending';

  const validDialogues: readonly DialogueStage[] = [
    'initial',
    'clarified',
    'accepted',
    'ready_to_serve',
    'reacting',
    'abandoned',
    'leaving',
  ];
  const dialogueStage: DialogueStage = validDialogues.includes(
    snap.dialogueStage as DialogueStage,
  )
    ? (snap.dialogueStage as DialogueStage)
    : 'initial';

  return {
    snapshotVersion:
      typeof snap.snapshotVersion === 'number' ? snap.snapshotVersion : 1,
    savedAtIso:
      typeof snap.savedAtIso === 'string'
        ? snap.savedAtIso
        : new Date().toISOString(),
    dayNumber: Math.max(1, Math.floor(snap.dayNumber)),
    clockMinutes: snap.clockMinutes,
    isClosingTimeReached: Boolean(snap.isClosingTimeReached),
    activeView,
    orderStatus,
    dialogueStage,
    activeOrder: snap.activeOrder,
    customerPatience: snap.customerPatience,
    livePrepPlate: sanitizePlateState(snap.livePrepPlate),
    preparedPlate: snap.preparedPlate
      ? sanitizePlateState(snap.preparedPlate)
      : null,
    evaluation: snap.evaluation ?? null,
    orderEvaluated: Boolean(snap.orderEvaluated),
    lastPayout:
      typeof snap.lastPayout === 'number' && Number.isFinite(snap.lastPayout)
        ? roundCurrency(snap.lastPayout)
        : null,
    completedOrderCount:
      typeof snap.completedOrderCount === 'number' &&
      Number.isFinite(snap.completedOrderCount)
        ? Math.max(0, Math.floor(snap.completedOrderCount))
        : 0,
    completedOrderIds: Array.isArray(snap.completedOrderIds)
      ? snap.completedOrderIds.filter(
          (id): id is number => typeof id === 'number' && Number.isFinite(id),
        )
      : [],
    recentCustomerIds: Array.isArray(snap.recentCustomerIds)
      ? snap.recentCustomerIds.filter((id): id is string => typeof id === 'string')
      : [],
    todayCustomerIds: Array.isArray(snap.todayCustomerIds)
      ? snap.todayCustomerIds.filter((id): id is string => typeof id === 'string')
      : undefined,
    dailyStats: normalizeDailyStats(snap.dailyStats),
  };
}

function partitionMigratedCustomerRecords(
  rawActive: unknown,
  rawLegacy?: unknown,
): {
  readonly canonical: Record<string, CustomerVisitRecord>;
  readonly legacy: Record<string, ArchivedLegacyCustomerRecord>;
} {
  const activeSanitized = sanitizeCustomerRecords(rawActive);
  const existingLegacy = sanitizeCustomerRecords(rawLegacy);
  const canonical: Record<string, CustomerVisitRecord> = {};
  const legacy: Record<string, ArchivedLegacyCustomerRecord> = {};

  for (const [id, rec] of Object.entries(existingLegacy)) {
    if (isCanonicalFaceId(id)) {
      canonical[id] = rec;
    } else {
      legacy[id] = {
        ...rec,
        archivedReason: /^(res_|sig_)/.test(id)
          ? 'retired_procedural_resident'
          : 'retired_legacy_cast',
      };
    }
  }

  for (const [id, rec] of Object.entries(activeSanitized)) {
    if (isCanonicalFaceId(id)) {
      canonical[id] = rec;
    } else {
      // Archive retired pre-overhaul records without silently reassigning to a canonical FACE ID
      legacy[id] = {
        ...rec,
        archivedReason: /^(res_|sig_)/.test(id)
          ? 'retired_procedural_resident'
          : 'retired_legacy_cast',
      };
    }
  }

  return { canonical, legacy };
}

function sanitizeCustomerRecords(
  raw: unknown,
): Record<string, CustomerVisitRecord> {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const clean: Record<string, CustomerVisitRecord> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const rec = value as Partial<CustomerVisitRecord>;
    const visitCount =
      typeof rec.visitCount === 'number' && Number.isFinite(rec.visitCount)
        ? Math.max(0, Math.floor(rec.visitCount))
        : 0;
    const perfectCount =
      typeof rec.perfectCount === 'number' && Number.isFinite(rec.perfectCount)
        ? Math.max(0, Math.floor(rec.perfectCount))
        : 0;
    const lastVisitDay =
      typeof rec.lastVisitDay === 'number' && Number.isFinite(rec.lastVisitDay)
        ? Math.max(1, Math.floor(rec.lastVisitDay))
        : 1;
    const lastTier =
      rec.lastTier === 'perfect' ||
      rec.lastTier === 'good' ||
      rec.lastTier === 'needs_work'
        ? rec.lastTier
        : null;

    const totalAccuracySum =
      typeof rec.totalAccuracySum === 'number' &&
      Number.isFinite(rec.totalAccuracySum)
        ? Math.max(0, Math.round(rec.totalAccuracySum))
        : undefined;
    const lastOrderSummary =
      typeof rec.lastOrderSummary === 'string'
        ? rec.lastOrderSummary.slice(0, 140)
        : undefined;
    const lastDish =
      rec.lastDish === 'classic_fuchka' || rec.lastDish === 'doi_fuchka'
        ? rec.lastDish
        : undefined;
    const lastRecipeId =
      typeof rec.lastRecipeId === 'string' && rec.lastRecipeId.length > 0
        ? (rec.lastRecipeId.slice(0, 48) as CustomerVisitRecord['lastRecipeId'])
        : undefined;
    const lastSpiceLevel =
      rec.lastSpiceLevel === 'mild' ||
      rec.lastSpiceLevel === 'medium' ||
      rec.lastSpiceLevel === 'spicy'
        ? rec.lastSpiceLevel
        : undefined;
    const doiVisitsCount =
      typeof rec.doiVisitsCount === 'number' &&
      Number.isFinite(rec.doiVisitsCount) &&
      rec.doiVisitsCount > 0
        ? Math.floor(rec.doiVisitsCount)
        : undefined;
    const classicVisitsCount =
      typeof rec.classicVisitsCount === 'number' &&
      Number.isFinite(rec.classicVisitsCount) &&
      rec.classicVisitsCount > 0
        ? Math.floor(rec.classicVisitsCount)
        : undefined;

    clean[key] = {
      customerId: typeof rec.customerId === 'string' ? rec.customerId : key,
      visitCount,
      perfectCount,
      lastTier,
      lastVisitDay,
      ...(totalAccuracySum !== undefined ? { totalAccuracySum } : {}),
      ...(lastOrderSummary !== undefined ? { lastOrderSummary } : {}),
      ...(lastDish !== undefined ? { lastDish } : {}),
      ...(lastRecipeId !== undefined ? { lastRecipeId } : {}),
      ...(lastSpiceLevel !== undefined ? { lastSpiceLevel } : {}),
      ...(doiVisitsCount !== undefined ? { doiVisitsCount } : {}),
      ...(classicVisitsCount !== undefined ? { classicVisitsCount } : {}),
    };
  }
  return clean;
}

export function sanitizeShopProgress(raw: unknown): ShopProgressState {
  const defaults = createInitialShopProgress();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const parsed = raw as Partial<ShopProgressState>;

  // 1. Upgrade levels
  const upgradeLevels = createInitialUpgradeLevels();
  if (parsed.upgradeLevels && typeof parsed.upgradeLevels === 'object') {
    const rawLevels = parsed.upgradeLevels as Partial<Record<UpgradeId, unknown>>;
    for (const def of UPGRADE_CATALOG) {
      const val = rawLevels[def.id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        upgradeLevels[def.id] = Math.max(
          0,
          Math.min(getUpgradeMaxLevel(def.id), Math.floor(val)),
        );
      }
    }
  }

  // 1b. Task 015 physical kitchen equipment levels (defaults to 0 on legacy saves)
  const kitchenEquipmentLevels = createInitialKitchenEquipmentLevels();
  if (
    parsed.kitchenEquipmentLevels &&
    typeof parsed.kitchenEquipmentLevels === 'object'
  ) {
    const rawEquipLevels = parsed.kitchenEquipmentLevels as Partial<
      Record<KitchenEquipmentId, unknown>
    >;
    for (const def of KITCHEN_EQUIPMENT_CATALOG) {
      const val = rawEquipLevels[def.id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        kitchenEquipmentLevels[def.id] = Math.max(
          0,
          Math.min(getKitchenEquipmentMaxLevel(def.id), Math.floor(val)),
        );
      }
    }
  }

  // 1c. Task 015.5 Preparation Helpers (owned & independently toggled ON/OFF)
  const ownedHelperSet = new Set<HelperId>();
  const hasExplicitHelpersField = Array.isArray(parsed.ownedHelpers);
  if (Array.isArray(parsed.ownedHelpers)) {
    for (const item of parsed.ownedHelpers) {
      if (typeof item === 'string' && item in HELPER_CATALOG_BY_ID) {
        ownedHelperSet.add(item as HelperId);
      }
    }
  }
  // Seamless backward migration for players upgrading from Task 015 saves
  if (!hasExplicitHelpersField) {
    for (const migratedId of migrateLegacyEquipmentToHelpers(kitchenEquipmentLevels)) {
      ownedHelperSet.add(migratedId);
    }
  }

  const enabledHelperSet = new Set<HelperId>();
  if (Array.isArray(parsed.enabledHelpers)) {
    for (const item of parsed.enabledHelpers) {
      if (typeof item === 'string' && ownedHelperSet.has(item as HelperId)) {
        enabledHelperSet.add(item as HelperId);
      }
    }
  } else if (!hasExplicitHelpersField) {
    for (const migratedId of ownedHelperSet) {
      enabledHelperSet.add(migratedId);
    }
  }

  // 2. Unlocked playable ingredients (always preserve starter ingredients)
  const unlockedSet = new Set<PlayableIngredientId>(STARTER_UNLOCKED_INGREDIENTS);
  if (Array.isArray(parsed.unlockedIngredients)) {
    for (const item of parsed.unlockedIngredients) {
      if (typeof item === 'string') {
        const def =
          INGREDIENT_CATALOG_BY_ID[item as keyof typeof INGREDIENT_CATALOG_BY_ID];
        if (def && def.playable) {
          unlockedSet.add(def.id as PlayableIngredientId);
        }
      }
    }
  }
  // Ensure Tamarind Chutney is always bundled when Sweet Doi (Doi Fuchka dish) is unlocked
  if (unlockedSet.has('sweet_yogurt')) {
    unlockedSet.add('tamarind_chutney');
  }

  // 3. Owned decorations (always include default decorations)
  const ownedSet = new Set<DecorationId>(createInitialOwnedDecorations());
  if (Array.isArray(parsed.ownedDecorations)) {
    for (const item of parsed.ownedDecorations) {
      if (typeof item === 'string' && item in DECORATION_CATALOG_BY_ID) {
        ownedSet.add(item as DecorationId);
      }
    }
  }

  // 4. Equipped decorations (must be owned and match category)
  const equipped = createInitialEquippedDecorations();
  if (parsed.equippedDecorations && typeof parsed.equippedDecorations === 'object') {
    const rawEq = parsed.equippedDecorations as Partial<
      Record<DecorationCategory, unknown>
    >;
    for (const { id: cat } of DECORATION_CATEGORIES) {
      const candidate = rawEq[cat];
      if (
        typeof candidate === 'string' &&
        ownedSet.has(candidate as DecorationId) &&
        DECORATION_CATALOG_BY_ID[candidate as DecorationId]?.category === cat
      ) {
        equipped[cat] = candidate as DecorationId;
      }
    }
  }

  // 5. Equipment condition
  const equipment = createInitialEquipmentState();
  if (parsed.equipment && typeof parsed.equipment === 'object') {
    const rawEquip = parsed.equipment as Partial<
      Record<EquipmentId, Partial<EquipmentConditionEntry>>
    >;
    for (const def of EQUIPMENT_CATALOG) {
      const entry = rawEquip[def.id];
      if (entry && typeof entry === 'object') {
        const cond =
          typeof entry.condition === 'number' && Number.isFinite(entry.condition)
            ? Math.max(0, Math.min(100, Math.round(entry.condition)))
            : 100;
        const repairs =
          typeof entry.totalRepairs === 'number' && Number.isFinite(entry.totalRepairs)
            ? Math.max(0, Math.floor(entry.totalRepairs))
            : 0;
        equipment[def.id] = {
          id: def.id,
          condition: cond,
          totalRepairs: repairs,
        };
      }
    }
  }

  // 6. Transaction records
  const transactions: ShopTransactionRecord[] = [];
  if (Array.isArray(parsed.transactions)) {
    for (const entry of parsed.transactions) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Partial<ShopTransactionRecord>;
      if (
        typeof rec.id === 'string' &&
        typeof rec.itemId === 'string' &&
        typeof rec.label === 'string' &&
        typeof rec.amount === 'number' &&
        Number.isFinite(rec.amount) &&
        (rec.category === 'upgrade' ||
          rec.category === 'helper' ||
          rec.category === 'kitchen_equipment' ||
          rec.category === 'ingredient' ||
          rec.category === 'decoration' ||
          rec.category === 'repair')
      ) {
        transactions.push({
          id: rec.id,
          dayNumber:
            typeof rec.dayNumber === 'number' && Number.isFinite(rec.dayNumber)
              ? Math.max(1, Math.floor(rec.dayNumber))
              : 1,
          category: rec.category,
          itemId: rec.itemId,
          label: rec.label,
          amount: roundCurrency(rec.amount),
        });
      }
    }
  }

  return {
    upgradeLevels,
    ownedHelpers: Array.from(ownedHelperSet),
    enabledHelpers: Array.from(enabledHelperSet),
    kitchenEquipmentLevels,
    unlockedIngredients: Array.from(unlockedSet),
    ownedDecorations: Array.from(ownedSet),
    equippedDecorations: equipped,
    equipment,
    transactions: transactions.slice(-40),
  };
}

export function loadSavedProgress(
  storage: StorageAdapter | null = getDefaultStorage(),
): SaveGameData {
  const defaults = createDefaultSaveData();
  if (!storage) {
    return defaults;
  }

  try {
    const raw = storage.getItem(SAVE_STORAGE_KEY);
    if (!raw) {
      return defaults;
    }

    const parsed = JSON.parse(raw) as Partial<SaveGameData>;
    if (!parsed || typeof parsed !== 'object') {
      return defaults;
    }

    const rawDay =
      typeof parsed.dayNumber === 'number' && Number.isFinite(parsed.dayNumber)
        ? Math.max(1, Math.floor(parsed.dayNumber))
        : defaults.dayNumber;

    const money =
      typeof parsed.money === 'number' && Number.isFinite(parsed.money)
        ? roundCurrency(parsed.money)
        : defaults.money;

    const customerHappiness =
      typeof parsed.customerHappiness === 'number' &&
      Number.isFinite(parsed.customerHappiness)
        ? Math.max(0, Math.min(100, Math.round(parsed.customerHappiness)))
        : defaults.customerHappiness;

    const totalOrdersCompleted =
      typeof parsed.totalOrdersCompleted === 'number' &&
      Number.isFinite(parsed.totalOrdersCompleted)
        ? Math.max(0, Math.floor(parsed.totalOrdersCompleted))
        : 0;

    const unlocks = Array.isArray(parsed.unlocks)
      ? parsed.unlocks.filter((u): u is string => typeof u === 'string')
      : defaults.unlocks;

    const settings = sanitizeUserSettings(parsed.settings);

    // If the player refreshed while sitting on a settled Day-End Receipt / After-Hours shop,
    // cleanly advance to Day N+1 without re-charging rent or duplicating any profits.
    const pendingNextDay = parsed.pendingNextDay === true;
    const resolvedDay = pendingNextDay ? rawDay + 1 : rawDay;
    const activeShiftSnapshot = pendingNextDay
      ? null
      : sanitizeActiveShiftSnapshot(parsed.activeShiftSnapshot);

    const sanitizedShop = sanitizeShopProgress(parsed.shopProgress);
    const baseUnlocks = unlocks.length > 0 ? [...unlocks] : [...defaults.unlocks];
    if (
      sanitizedShop.unlockedIngredients.includes('sweet_yogurt') &&
      !baseUnlocks.includes('doi_fuchka')
    ) {
      baseUnlocks.push('doi_fuchka');
    }

    const sanitizedGardenBase = sanitizeGardenProgress(
      parsed.gardenProgress,
      rawDay,
    );
    const resolvedGarden = pendingNextDay
      ? advanceGardenGrowthForNewDay(sanitizedGardenBase, resolvedDay)
      : sanitizeGardenProgress(parsed.gardenProgress, resolvedDay);

    const partitioned = partitionMigratedCustomerRecords(
      parsed.customerRecords,
      parsed.legacyCustomerRecords,
    );

    return {
      version: SAVE_SCHEMA_VERSION,
      dayNumber: resolvedDay,
      money,
      customerHappiness,
      totalOrdersCompleted,
      customerRecords: partitioned.canonical,
      ...(Object.keys(partitioned.legacy).length > 0
        ? { legacyCustomerRecords: partitioned.legacy }
        : {}),
      unlocks: baseUnlocks,
      settings,
      pendingNextDay: false,
      shopProgress: sanitizedShop,
      mypadProgress: sanitizeMyPadProgress(
        parsed.mypadProgress,
        resolvedDay,
        totalOrdersCompleted,
      ),
      gardenProgress: resolvedGarden,
      restaurantCustomization: sanitizeCustomizationState(
        parsed.restaurantCustomization,
      ),
      neighbourhoodState: sanitizeNeighbourhoodState(
        parsed.neighbourhoodState,
        partitioned.canonical,
      ),
      activeShiftSnapshot,
    };
  } catch {
    return defaults;
  }
}

export function saveGameProgress(
  data: Omit<SaveGameData, 'version' | 'settings'> & {
    readonly settings: Partial<UserSettings> & { readonly soundEnabled: boolean };
  },
  storage: StorageAdapter | null = getDefaultStorage(),
): boolean {
  if (!storage) {
    return false;
  }

  try {
    const partitioned = partitionMigratedCustomerRecords(
      data.customerRecords,
      data.legacyCustomerRecords,
    );
    const payload: SaveGameData = {
      version: SAVE_SCHEMA_VERSION,
      dayNumber: Math.max(1, Math.floor(data.dayNumber)),
      money: roundCurrency(data.money),
      customerHappiness: Math.max(
        0,
        Math.min(100, Math.round(data.customerHappiness)),
      ),
      totalOrdersCompleted: Math.max(0, Math.floor(data.totalOrdersCompleted)),
      customerRecords: partitioned.canonical,
      ...(Object.keys(partitioned.legacy).length > 0
        ? { legacyCustomerRecords: partitioned.legacy }
        : {}),
      unlocks: [...data.unlocks],
      settings: sanitizeUserSettings(data.settings),
      pendingNextDay: data.pendingNextDay,
      shopProgress: sanitizeShopProgress(data.shopProgress),
      mypadProgress: sanitizeMyPadProgress(
        data.mypadProgress,
        Math.max(1, Math.floor(data.dayNumber)),
        Math.max(0, Math.floor(data.totalOrdersCompleted)),
      ),
      gardenProgress: sanitizeGardenProgress(
        data.gardenProgress,
        Math.max(1, Math.floor(data.dayNumber)),
      ),
      restaurantCustomization: sanitizeCustomizationState(
        data.restaurantCustomization,
      ),
      neighbourhoodState: sanitizeNeighbourhoodState(
        data.neighbourhoodState,
        partitioned.canonical,
      ),
      activeShiftSnapshot: data.pendingNextDay
        ? null
        : sanitizeActiveShiftSnapshot(data.activeShiftSnapshot),
    };
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function exportSaveDataJson(
  storage: StorageAdapter | null = getDefaultStorage(),
): string {
  const current = loadSavedProgress(storage);
  return JSON.stringify(
    {
      game: 'good-fuchka-great-fuchka',
      exportedAt: new Date().toISOString(),
      data: current,
    },
    null,
    2,
  );
}

export interface SaveImportResult {
  readonly ok: boolean;
  readonly message: string;
  readonly data?: SaveGameData;
}

/**
 * Strictly validates an imported JSON save file before writing to storage.
 * Never overwrites a valid existing save if validation fails.
 */
export function validateAndImportSaveJson(
  rawJson: string,
  storage: StorageAdapter | null = getDefaultStorage(),
): SaveImportResult {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return { ok: false, message: 'Import file is empty.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, message: 'Invalid JSON file — existing save kept.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, message: 'Unrecognized save format — existing save kept.' };
  }

  const envelope = parsed as { game?: unknown; data?: unknown };
  const candidate = (
    envelope.data && typeof envelope.data === 'object' ? envelope.data : parsed
  ) as Partial<SaveGameData>;

  if (
    typeof candidate.version !== 'number' ||
    candidate.version < 1 ||
    candidate.version > SAVE_SCHEMA_VERSION ||
    typeof candidate.dayNumber !== 'number' ||
    !Number.isFinite(candidate.dayNumber) ||
    candidate.dayNumber < 1 ||
    typeof candidate.money !== 'number' ||
    !Number.isFinite(candidate.money)
  ) {
    return {
      ok: false,
      message: 'Save file failed validation — existing save was not modified.',
    };
  }

  const sanitizedShop = sanitizeShopProgress(candidate.shopProgress);
  const importedUnlocks = Array.isArray(candidate.unlocks)
    ? candidate.unlocks.filter((u): u is string => typeof u === 'string')
    : ['classic_fuchka'];
  if (
    sanitizedShop.unlockedIngredients.includes('sweet_yogurt') &&
    !importedUnlocks.includes('doi_fuchka')
  ) {
    importedUnlocks.push('doi_fuchka');
  }

  const partitionedImported = partitionMigratedCustomerRecords(
    candidate.customerRecords,
    candidate.legacyCustomerRecords,
  );
  const sanitized: SaveGameData = {
    version: SAVE_SCHEMA_VERSION,
    dayNumber: Math.max(1, Math.floor(candidate.dayNumber)),
    money: roundCurrency(candidate.money),
    customerHappiness:
      typeof candidate.customerHappiness === 'number' &&
      Number.isFinite(candidate.customerHappiness)
        ? Math.max(0, Math.min(100, Math.round(candidate.customerHappiness)))
        : 100,
    totalOrdersCompleted:
      typeof candidate.totalOrdersCompleted === 'number' &&
      Number.isFinite(candidate.totalOrdersCompleted)
        ? Math.max(0, Math.floor(candidate.totalOrdersCompleted))
        : 0,
    customerRecords: partitionedImported.canonical,
    ...(Object.keys(partitionedImported.legacy).length > 0
      ? { legacyCustomerRecords: partitionedImported.legacy }
      : {}),
    unlocks: importedUnlocks,
    settings: sanitizeUserSettings(candidate.settings),
    pendingNextDay: Boolean(candidate.pendingNextDay),
    shopProgress: sanitizedShop,
    mypadProgress: sanitizeMyPadProgress(
      candidate.mypadProgress,
      Math.max(1, Math.floor(candidate.dayNumber)),
      typeof candidate.totalOrdersCompleted === 'number'
        ? Math.max(0, Math.floor(candidate.totalOrdersCompleted))
        : 0,
    ),
    gardenProgress: sanitizeGardenProgress(
      candidate.gardenProgress,
      Math.max(1, Math.floor(candidate.dayNumber)),
    ),
    restaurantCustomization: sanitizeCustomizationState(
      candidate.restaurantCustomization,
    ),
    neighbourhoodState: sanitizeNeighbourhoodState(
      candidate.neighbourhoodState,
      partitionedImported.canonical,
    ),
    activeShiftSnapshot: candidate.pendingNextDay
      ? null
      : sanitizeActiveShiftSnapshot(candidate.activeShiftSnapshot),
  };

  if (storage) {
    try {
      storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      return {
        ok: false,
        message: 'Could not write to browser storage (quota or privacy restriction).',
      };
    }
  }

  return {
    ok: true,
    message: `Imported Day ${sanitized.dayNumber} save (${sanitized.money.toFixed(2)} Taka).`,
    data: sanitized,
  };
}

export function clearSavedProgress(
  storage: StorageAdapter | null = getDefaultStorage(),
): void {
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Ignore storage clear errors
  }
}
