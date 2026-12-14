import type { CustomerVisitRecord } from '../customers/customerTypes';
import { STARTING_BALANCE, roundCurrency } from '../day/economy';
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
  INGREDIENT_CATALOG_BY_ID,
  STARTER_UNLOCKED_INGREDIENTS,
} from '../shop/ingredientCatalog';
import { createInitialShopProgress } from '../shop/shopManager';
import type {
  DecorationCategory,
  DecorationId,
  EquipmentConditionEntry,
  EquipmentId,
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

export const SAVE_STORAGE_KEY = 'gfgf_restaurant_save_v1';
export const SAVE_SCHEMA_VERSION = 2;

export interface SavedSettings {
  readonly soundEnabled: boolean;
}

export interface SaveGameData {
  readonly version: number;
  readonly dayNumber: number;
  readonly money: number;
  readonly customerHappiness: number;
  readonly totalOrdersCompleted: number;
  readonly customerRecords: Readonly<Record<string, CustomerVisitRecord>>;
  readonly unlocks: readonly string[];
  readonly settings: SavedSettings;
  /**
   * True when the player finished `dayNumber` and is currently viewing its receipt or after-hours shop.
   * Prevents double-settling or replaying an already-settled day on refresh.
   */
  readonly pendingNextDay: boolean;
  readonly shopProgress?: ShopProgressState;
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
    settings: { soundEnabled: true },
    pendingNextDay: false,
    shopProgress: createInitialShopProgress(),
  };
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

    clean[key] = {
      customerId: typeof rec.customerId === 'string' ? rec.customerId : key,
      visitCount,
      perfectCount,
      lastTier,
      lastVisitDay,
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

    const soundEnabled =
      typeof parsed.settings?.soundEnabled === 'boolean'
        ? parsed.settings.soundEnabled
        : true;

    // If the player refreshed while sitting on a settled Day-End Receipt / After-Hours shop,
    // cleanly advance to Day N+1 without re-charging rent or duplicating any profits.
    const pendingNextDay = parsed.pendingNextDay === true;
    const resolvedDay = pendingNextDay ? rawDay + 1 : rawDay;

    return {
      version: SAVE_SCHEMA_VERSION,
      dayNumber: resolvedDay,
      money,
      customerHappiness,
      totalOrdersCompleted,
      customerRecords: sanitizeCustomerRecords(parsed.customerRecords),
      unlocks: unlocks.length > 0 ? unlocks : defaults.unlocks,
      settings: { soundEnabled },
      pendingNextDay: false,
      shopProgress: sanitizeShopProgress(parsed.shopProgress),
    };
  } catch {
    return defaults;
  }
}

export function saveGameProgress(
  data: Omit<SaveGameData, 'version'>,
  storage: StorageAdapter | null = getDefaultStorage(),
): boolean {
  if (!storage) {
    return false;
  }

  try {
    const payload: SaveGameData = {
      version: SAVE_SCHEMA_VERSION,
      dayNumber: Math.max(1, Math.floor(data.dayNumber)),
      money: roundCurrency(data.money),
      customerHappiness: Math.max(
        0,
        Math.min(100, Math.round(data.customerHappiness)),
      ),
      totalOrdersCompleted: Math.max(0, Math.floor(data.totalOrdersCompleted)),
      customerRecords: data.customerRecords,
      unlocks: [...data.unlocks],
      settings: { soundEnabled: data.settings.soundEnabled },
      pendingNextDay: data.pendingNextDay,
      shopProgress: sanitizeShopProgress(data.shopProgress),
    };
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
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
