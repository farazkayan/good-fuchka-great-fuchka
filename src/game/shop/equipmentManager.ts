import { ASSET_KEYS } from '../assets/assetManifest';
import type { DailyStats } from '../day/dailyStats';
import { EQUIPMENT_REPAIR_PRICES } from '../day/economyConfig';
import type {
  EquipmentConditionEntry,
  EquipmentDefinition,
  EquipmentId,
} from './shopTypes';

/** Condition threshold below which equipment requires a real repair. */
export const EQUIPMENT_REPAIR_THRESHOLD = 50;

export const EQUIPMENT_CATALOG: readonly EquipmentDefinition[] = [
  {
    id: 'ingredient_cooler',
    name: 'Spice & Produce Cooler',
    iconKey: ASSET_KEYS.SHOP_UPGRADE_STORAGE,
    repairCost: EQUIPMENT_REPAIR_PRICES.ingredient_cooler,
    healthyDescription: 'Chilled and sealed tightly — keeping ingredients crisp and economical.',
    wornIssueTitle: 'Cooler seal is leaking warm air',
    wornConsequence: 'Ingredients spoil faster (+15% per-use ingredient supply cost until repaired).',
  },
  {
    id: 'prep_station_unit',
    name: 'Fuchka Prep Station',
    iconKey: ASSET_KEYS.SHOP_UPGRADE_PREP,
    repairCost: EQUIPMENT_REPAIR_PRICES.prep_station_unit,
    healthyDescription: 'Prep rails, ladles, and assembly board are smooth and well-aligned.',
    wornIssueTitle: 'Prep tongs & rail latches are loose',
    wornConsequence: 'Slightly tighter assembly snap zone until tightened and serviced.',
  },
  {
    id: 'serving_counter_unit',
    name: 'Front Serving Counter',
    iconKey: ASSET_KEYS.COUNTER_POS_REGISTER,
    repairCost: EQUIPMENT_REPAIR_PRICES.serving_counter_unit,
    healthyDescription: 'Counter finish, bell, and register are spotless and welcoming.',
    wornIssueTitle: 'Register hinge & counter bell sticking',
    wornConsequence: 'Guests tip 10% less until the serving counter is serviced.',
  },
];

export const EQUIPMENT_CATALOG_BY_ID: Readonly<
  Record<EquipmentId, EquipmentDefinition>
> = EQUIPMENT_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<EquipmentId, EquipmentDefinition>,
);

export function createInitialEquipmentState(): Record<
  EquipmentId,
  EquipmentConditionEntry
> {
  return {
    ingredient_cooler: {
      id: 'ingredient_cooler',
      condition: 100,
      totalRepairs: 0,
    },
    prep_station_unit: {
      id: 'prep_station_unit',
      condition: 100,
      totalRepairs: 0,
    },
    serving_counter_unit: {
      id: 'serving_counter_unit',
      condition: 100,
      totalRepairs: 0,
    },
  };
}

export function isEquipmentNeedingRepair(entry: EquipmentConditionEntry): boolean {
  return entry.condition < EQUIPMENT_REPAIR_THRESHOLD;
}

export function getEquipmentNeedingRepair(
  equipment: Readonly<Record<EquipmentId, EquipmentConditionEntry>>,
): readonly EquipmentConditionEntry[] {
  return EQUIPMENT_CATALOG.map((def) => equipment[def.id]).filter(
    (entry): entry is EquipmentConditionEntry =>
      Boolean(entry) && isEquipmentNeedingRepair(entry),
  );
}

export function hasAnyRepairNeeded(
  equipment: Readonly<Record<EquipmentId, EquipmentConditionEntry>>,
): boolean {
  return getEquipmentNeedingRepair(equipment).length > 0;
}

/**
 * Applies authentic, gradual daily wear based on actual restaurant usage during a completed shift.
 * Ensures repairs occur occasionally over multi-day play rather than artificially every single day.
 */
export function applyDailyEquipmentWear(
  equipment: Readonly<Record<EquipmentId, EquipmentConditionEntry>>,
  dailyStats: DailyStats,
): Record<EquipmentId, EquipmentConditionEntry> {
  const ordersServed = Math.max(0, dailyStats.completedOrders);
  const customersSeen = Math.max(0, dailyStats.customersServed);
  const ingredientSpend = Math.max(0, dailyStats.ingredientCosts);

  const coolerWear = Math.min(12, Math.round(4 + ingredientSpend * 0.22));
  const prepWear = Math.min(13, Math.round(4 + ordersServed * 1.1));
  const counterWear = Math.min(12, Math.round(3 + customersSeen * 1.0));

  const clampCond = (v: number) => Math.max(15, Math.min(100, Math.round(v)));

  return {
    ingredient_cooler: {
      ...equipment.ingredient_cooler,
      condition: clampCond(equipment.ingredient_cooler.condition - coolerWear),
    },
    prep_station_unit: {
      ...equipment.prep_station_unit,
      condition: clampCond(equipment.prep_station_unit.condition - prepWear),
    },
    serving_counter_unit: {
      ...equipment.serving_counter_unit,
      condition: clampCond(equipment.serving_counter_unit.condition - counterWear),
    },
  };
}
