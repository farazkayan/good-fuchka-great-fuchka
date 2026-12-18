import { ASSET_KEYS } from '../assets/assetManifest';
import {
  UPGRADE_MODIFIER_TABLES,
  UPGRADE_TIER_PRICES,
} from '../day/economyConfig';
import type {
  DerivedUpgradeModifiers,
  EquipmentConditionEntry,
  EquipmentId,
  UpgradeDefinition,
  UpgradeId,
} from './shopTypes';

export const UPGRADE_CATALOG: readonly UpgradeDefinition[] = [
  {
    id: 'extended_hours',
    category: 'restaurant',
    name: 'Extended Hours',
    shortDescription: 'Keep the fuchka stall lit later to welcome evening regulars.',
    iconKey: ASSET_KEYS.SHOP_UPGRADE_HOURS,
    accentColor: 0xe6a13a,
    levels: [
      {
        level: 1,
        cost: UPGRADE_TIER_PRICES.extended_hours[0]!,
        effectLabel: 'Open until 10:00 PM (+1 hr)',
      },
      {
        level: 2,
        cost: UPGRADE_TIER_PRICES.extended_hours[1]!,
        effectLabel: 'Open until 11:00 PM (+2 hrs)',
      },
      {
        level: 3,
        cost: UPGRADE_TIER_PRICES.extended_hours[2]!,
        effectLabel: 'Open until 12:00 AM (+3 hrs)',
      },
    ],
  },
  {
    id: 'customer_service',
    category: 'restaurant',
    name: 'Warm Hospitality',
    shortDescription: 'Complimentary spice-chai aroma keeps waiting guests calmer.',
    iconKey: ASSET_KEYS.SHOP_UPGRADE_SERVICE,
    accentColor: 0xe06b4f,
    levels: [
      {
        level: 1,
        cost: UPGRADE_TIER_PRICES.customer_service[0]!,
        effectLabel: '10% slower patience decay',
      },
      {
        level: 2,
        cost: UPGRADE_TIER_PRICES.customer_service[1]!,
        effectLabel: '19% slower patience decay',
      },
      {
        level: 3,
        cost: UPGRADE_TIER_PRICES.customer_service[2]!,
        effectLabel: '28% slower patience decay',
      },
    ],
  },
  {
    id: 'ingredient_storage',
    category: 'tools',
    name: 'Fresh Cooler Storage',
    shortDescription: 'Insulated spice & produce storage cuts daily ingredient waste.',
    iconKey: ASSET_KEYS.SHOP_UPGRADE_STORAGE,
    accentColor: 0x5c9b72,
    levels: [
      {
        level: 1,
        cost: UPGRADE_TIER_PRICES.ingredient_storage[0]!,
        effectLabel: '8% lower ingredient cost',
      },
      {
        level: 2,
        cost: UPGRADE_TIER_PRICES.ingredient_storage[1]!,
        effectLabel: '15% lower ingredient cost',
      },
      {
        level: 3,
        cost: UPGRADE_TIER_PRICES.ingredient_storage[2]!,
        effectLabel: '22% lower ingredient cost',
      },
    ],
  },
  {
    id: 'prep_station',
    category: 'tools',
    name: 'Precision Prep Tools',
    shortDescription: 'Balanced brass ladle & tongs make manual prep faster and wider.',
    iconKey: ASSET_KEYS.SHOP_UPGRADE_PREP,
    accentColor: 0xd58a3b,
    levels: [
      {
        level: 1,
        cost: UPGRADE_TIER_PRICES.prep_station[0]!,
        effectLabel: 'Wider snap zone & 14% faster prep motion',
      },
      {
        level: 2,
        cost: UPGRADE_TIER_PRICES.prep_station[1]!,
        effectLabel: 'Master snap zone & 25% faster prep motion',
      },
    ],
  },
  {
    id: 'serving_counter',
    category: 'restaurant',
    name: 'Serving Counter Polish',
    shortDescription: 'Smooth mahogany pass-through makes handoffs effortless and ups tips.',
    iconKey: ASSET_KEYS.SHOP_UPGRADE_SERVING_COUNTER,
    accentColor: 0xc97b3e,
    levels: [
      {
        level: 1,
        cost: UPGRADE_TIER_PRICES.serving_counter[0]!,
        effectLabel: '+8% tips & wider handoff zone',
      },
      {
        level: 2,
        cost: UPGRADE_TIER_PRICES.serving_counter[1]!,
        effectLabel: '+15% tips & effortless handoff',
      },
    ],
  },
  {
    id: 'customer_capacity',
    category: 'restaurant',
    name: 'Extra Seating & Foot Traffic',
    shortDescription: 'Expanded seating & street aroma welcome lively neighborhood foodies faster.',
    iconKey: ASSET_KEYS.SHOP_UPGRADE_FOOT_TRAFFIC,
    accentColor: 0xd95f4e,
    unlockRequirement: {
      type: 'day',
      minDay: 2,
      label: 'Unlocks on Day 2',
    },
    levels: [
      {
        level: 1,
        cost: UPGRADE_TIER_PRICES.customer_capacity[0]!,
        effectLabel: 'Faster arrivals & more foodie visits',
      },
      {
        level: 2,
        cost: UPGRADE_TIER_PRICES.customer_capacity[1]!,
        effectLabel: 'Bustling queue & top foodie crowd',
      },
    ],
  },
  {
    id: 'filling_dispenser',
    category: 'tools',
    name: 'Assisted Filling Scoop',
    shortDescription: 'Portions spiced potato-chickpea filling cleanly with less waste.',
    iconKey: ASSET_KEYS.SHOP_UPGRADE_FILLING_SCOOP,
    accentColor: 0xb87333,
    unlockRequirement: {
      type: 'day',
      minDay: 3,
      label: 'Unlocks on Day 3',
    },
    levels: [
      {
        level: 1,
        cost: UPGRADE_TIER_PRICES.filling_dispenser[0]!,
        effectLabel: '+৳0.30 plate craft bonus & -10% filling cost',
      },
      {
        level: 2,
        cost: UPGRADE_TIER_PRICES.filling_dispenser[1]!,
        effectLabel: '+৳0.60 plate craft bonus & -18% filling cost',
      },
    ],
  },
];

export const UPGRADE_CATALOG_BY_ID: Readonly<Record<UpgradeId, UpgradeDefinition>> =
  UPGRADE_CATALOG.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<UpgradeId, UpgradeDefinition>,
  );

export function createInitialUpgradeLevels(): Record<UpgradeId, number> {
  return {
    extended_hours: 0,
    customer_service: 0,
    prep_station: 0,
    ingredient_storage: 0,
    serving_counter: 0,
    customer_capacity: 0,
    filling_dispenser: 0,
  };
}

export function getUpgradeDefinition(id: UpgradeId): UpgradeDefinition {
  return UPGRADE_CATALOG_BY_ID[id];
}

export function getNextUpgradeTier(id: UpgradeId, currentLevel: number) {
  const def = UPGRADE_CATALOG_BY_ID[id];
  if (!def) return null;
  return def.levels.find((tier) => tier.level === currentLevel + 1) ?? null;
}

export function getUpgradeMaxLevel(id: UpgradeId): number {
  return UPGRADE_CATALOG_BY_ID[id]?.levels.length ?? 0;
}

export function computeUpgradeModifiers(
  levels: Readonly<Record<UpgradeId, number>>,
  equipment?: Readonly<Record<EquipmentId, EquipmentConditionEntry>>,
): DerivedUpgradeModifiers {
  const hoursLvl = levels.extended_hours ?? 0;
  const serviceLvl = levels.customer_service ?? 0;
  const storageLvl = levels.ingredient_storage ?? 0;
  const prepLvl = levels.prep_station ?? 0;
  const counterLvl = levels.serving_counter ?? 0;
  const capacityLvl = levels.customer_capacity ?? 0;
  const scoopLvl = levels.filling_dispenser ?? 0;

  const coolerWorn = (equipment?.ingredient_cooler?.condition ?? 100) < 50;
  const prepWorn = (equipment?.prep_station_unit?.condition ?? 100) < 50;
  const counterWorn = (equipment?.serving_counter_unit?.condition ?? 100) < 50;

  const pick = (table: readonly number[], level: number, fallback: number): number =>
    table[Math.min(level, table.length - 1)] ?? fallback;

  const baseStorageMult = pick(
    UPGRADE_MODIFIER_TABLES.ingredientStorageCost,
    storageLvl,
    1.0,
  );
  const ingredientCostMultiplier = coolerWorn
    ? Math.round(baseStorageMult * 1.15 * 100) / 100
    : baseStorageMult;

  const basePrepRadius = pick(UPGRADE_MODIFIER_TABLES.prepSnapRadiusPx, prepLvl, 74);
  const prepSnapRadiusPx = prepWorn ? Math.max(58, basePrepRadius - 14) : basePrepRadius;

  const basePrepSpeed = pick(UPGRADE_MODIFIER_TABLES.prepSpeedMultiplier, prepLvl, 1.0);
  const prepSpeedMultiplier = prepWorn
    ? Math.round(basePrepSpeed * 1.12 * 100) / 100
    : basePrepSpeed;

  const baseTipBonus = pick(UPGRADE_MODIFIER_TABLES.servingCounterTipBonus, counterLvl, 0);
  const tipBonusRatio = counterWorn ? baseTipBonus - 0.1 : baseTipBonus;

  return {
    extraShiftMinutes: hoursLvl * UPGRADE_MODIFIER_TABLES.extraShiftMinutesPerLevel,
    patienceDecayMultiplier: pick(
      UPGRADE_MODIFIER_TABLES.patienceDecay,
      serviceLvl,
      1.0,
    ),
    ingredientCostMultiplier,
    fillingCostMultiplier: pick(
      UPGRADE_MODIFIER_TABLES.fillingScoopCost,
      scoopLvl,
      1.0,
    ),
    fillingBonusPerPlate: pick(
      UPGRADE_MODIFIER_TABLES.fillingScoopCraftBonus,
      scoopLvl,
      0,
    ),
    prepSnapRadiusPx,
    prepSpeedMultiplier,
    counterHandoffBonusPx: pick(
      UPGRADE_MODIFIER_TABLES.servingCounterHandoffPx,
      counterLvl,
      0,
    ),
    tipBonusRatio,
    doorwayTurnaroundMultiplier: pick(
      UPGRADE_MODIFIER_TABLES.doorwayTurnaround,
      capacityLvl,
      1.0,
    ),
    foodieSpawnBonus: pick(UPGRADE_MODIFIER_TABLES.foodieSpawnBonus, capacityLvl, 0),
  };
}
