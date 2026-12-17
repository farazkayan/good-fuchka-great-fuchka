import type {
  KitchenEquipmentDefinition,
  KitchenEquipmentId,
} from './shopTypes';

/**
 * Five evolving physical kitchen equipment & controlled-automation stations
 * tailored to Good Fuchka, Great Fuchka's Bengali street-food kitchen.
 *
 * Progression design:
 * - Day 1 remains pure manual cooking so the player learns the tactile craft first.
 * - Equipment unlocks gradually from Day 2 through Day 5 (+ Doi Fuchka dish unlock).
 * - Every level provides a tangible, player-initiated gameplay improvement—never
 *   invisible stat percentages or autonomous order completion.
 */
export const KITCHEN_EQUIPMENT_CATALOG: readonly KitchenEquipmentDefinition[] = [
  {
    id: 'shell_staging_rack',
    name: 'Shell Staging Rack',
    shortDescription:
      'Hand-crafted teak rack stages crispy fuchka shells neatly for rapid multi-shell placement.',
    accentColor: 0xd99b43,
    stationArea: 'shells',
    unlockRequirement: {
      type: 'day',
      minDay: 2,
      label: 'Unlocks on Day 2',
    },
    levels: [
      {
        level: 1,
        name: 'Organised Shell Rack',
        cost: 22,
        effectLabel: 'Stage 2 shells onto the plate in one tap',
        shortBadge: 'Stage ×2',
      },
      {
        level: 2,
        name: 'Multi-Shell Staging Rack',
        cost: 38,
        effectLabel: 'Stage 3 shells at once · Batch-crack 3 shells',
        shortBadge: 'Stage ×3',
      },
      {
        level: 3,
        name: 'Master Staging Tower',
        cost: 58,
        effectLabel: 'Stage up to 6 shells · Batch-crack all shells',
        shortBadge: 'Stage ×6',
      },
    ],
  },
  {
    id: 'filling_station',
    name: 'Filling Prep Station',
    shortDescription:
      'Copper-and-brass Aloo & Chola hopper portions spiced potato filling across cracked shells.',
    accentColor: 0xc26e38,
    stationArea: 'filling',
    unlockRequirement: {
      type: 'day',
      minDay: 3,
      label: 'Unlocks on Day 3',
    },
    levels: [
      {
        level: 1,
        name: 'Brass Portion Press',
        cost: 26,
        effectLabel: 'Fill 2 cracked shells in one press · Snappy scoop',
        shortBadge: 'Fill ×2',
      },
      {
        level: 2,
        name: 'Twin-Nozzle Hopper',
        cost: 44,
        effectLabel: 'Fill 3 cracked shells per press · 2× manual scoop',
        shortBadge: 'Fill ×3',
      },
      {
        level: 3,
        name: 'Precision Batch Press',
        cost: 66,
        effectLabel: 'Fill all cracked shells at once · 3× manual scoop',
        shortBadge: 'Fill All',
      },
    ],
  },
  {
    id: 'tok_dispenser',
    name: 'Tok Dispenser',
    shortDescription:
      'Metered terracotta-and-brass tamarind tok tap delivers crisp 1×, 2×, and infused pours.',
    accentColor: 0xa64a32,
    stationArea: 'tok',
    unlockRequirement: {
      type: 'day',
      minDay: 4,
      label: 'Unlocks on Day 4',
    },
    levels: [
      {
        level: 1,
        name: 'Controlled Tok Spout',
        cost: 24,
        effectLabel: 'One-tap metered 1× tamarind tok pour',
        shortBadge: '1× Pour',
      },
      {
        level: 2,
        name: 'Dual-Meter Dispenser',
        cost: 42,
        effectLabel: 'Dedicated 1× & 2× Extra Tangy instant levers',
        shortBadge: '1× / 2×',
      },
      {
        level: 3,
        name: 'Precision Infusion Tower',
        cost: 64,
        effectLabel: '1× / 2× levers + instant pour with selected infusion',
        shortBadge: '1×/2×+Inf',
      },
    ],
  },
  {
    id: 'garnish_board',
    name: 'Garnish Prep Board',
    shortDescription:
      'Measured teak prep board applies your selected garnish cleanly across multiple shells.',
    accentColor: 0x4f8c47,
    stationArea: 'garnish',
    unlockRequirement: {
      type: 'day',
      minDay: 5,
      label: 'Unlocks on Day 5',
    },
    levels: [
      {
        level: 1,
        name: 'Teak Prep Surface',
        cost: 28,
        effectLabel: 'Apply selected garnish to 2 filled shells at once',
        shortBadge: 'Batch ×2',
      },
      {
        level: 2,
        name: 'Multi-Cup Garnish Board',
        cost: 48,
        effectLabel: 'Board batches 3 shells · Manual tap tops 2 shells',
        shortBadge: 'Batch ×3',
      },
      {
        level: 3,
        name: 'Chef Garnish Station',
        cost: 70,
        effectLabel: 'Board tops all filled shells · Manual tap tops 3',
        shortBadge: 'Batch All',
      },
    ],
  },
  {
    id: 'doi_chiller',
    name: 'Doi Chiller & Dispenser',
    shortDescription:
      'Dedicated chilled matka station coats Doi Fuchka platters with smooth yogurt & chutney swirls.',
    accentColor: 0x4c8e7c,
    stationArea: 'doi',
    unlockRequirement: {
      type: 'dish',
      requiresDish: 'doi_fuchka',
      minDay: 5,
      label: 'Unlock Doi Fuchka first',
    },
    levels: [
      {
        level: 1,
        name: 'Chilled Matka Station',
        cost: 30,
        effectLabel: 'One-tap smooth 1× chilled Sweet Doi coating',
        shortBadge: '1× Doi',
      },
      {
        level: 2,
        name: 'Controlled Doi Dispenser',
        cost: 50,
        effectLabel: 'Dedicated 1× & 2× Extra Sweet Doi precision levers',
        shortBadge: '1× / 2×',
      },
      {
        level: 3,
        name: 'Master Platter Dispenser',
        cost: 72,
        effectLabel: '1× / 2× Doi levers + metered Chutney ribbon spout',
        shortBadge: 'Doi+Chut',
      },
    ],
  },
];

export const KITCHEN_EQUIPMENT_BY_ID: Readonly<
  Record<KitchenEquipmentId, KitchenEquipmentDefinition>
> = KITCHEN_EQUIPMENT_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<KitchenEquipmentId, KitchenEquipmentDefinition>,
);

export function createInitialKitchenEquipmentLevels(): Record<
  KitchenEquipmentId,
  number
> {
  return {
    shell_staging_rack: 0,
    filling_station: 0,
    tok_dispenser: 0,
    garnish_board: 0,
    doi_chiller: 0,
  };
}

export function getKitchenEquipmentDefinition(
  id: KitchenEquipmentId,
): KitchenEquipmentDefinition {
  return KITCHEN_EQUIPMENT_BY_ID[id];
}

export function getKitchenEquipmentMaxLevel(id: KitchenEquipmentId): number {
  return KITCHEN_EQUIPMENT_BY_ID[id]?.levels.length ?? 0;
}

export function getNextKitchenEquipmentTier(
  id: KitchenEquipmentId,
  currentLevel: number,
) {
  const def = KITCHEN_EQUIPMENT_BY_ID[id];
  if (!def) return null;
  return def.levels.find((tier) => tier.level === currentLevel + 1) ?? null;
}

export interface KitchenEquipmentCapabilities {
  /** Number of shells placed per rack tap (0 when unowned, 2/3/6 for Lv 1/2/3). */
  readonly shellStageBatchSize: number;
  /** Number of whole shells cracked per rack tap when no empty slots remain (0/3/6). */
  readonly shellCrackBatchSize: number;
  /** Number of cracked shells filled per Filling Station tap (0/2/3/6). */
  readonly fillingStationBatchSize: number;
  /** Number of cracked shells filled per manual Aloo & Chola tap (1/1/2/3). */
  readonly manualFillBatchSize: number;
  /** Faster scoop/portion animation multiplier (1.0 -> 0.82 -> 0.72 -> 0.65). */
  readonly fillAnimSpeedMultiplier: number;
  /** Tok dispenser supports 1x quick pour (Lv 1+). */
  readonly tokQuick1x: boolean;
  /** Tok dispenser supports direct 2x Extra Tangy lever (Lv 2+). */
  readonly tokQuick2x: boolean;
  /** Tok dispenser supports one-tap pour + selected infusion (Lv 3). */
  readonly tokInfusionAssist: boolean;
  /** Number of filled shells garnished per Garnish Board tap (0/2/3/6). */
  readonly garnishBoardBatchSize: number;
  /** Number of filled shells garnished per manual garnish tap (1/1/2/3). */
  readonly manualGarnishBatchSize: number;
  /** Doi chiller supports 1x quick chilled coat (Lv 1+). */
  readonly doiQuick1x: boolean;
  /** Doi chiller supports direct 2x Extra Sweet Doi lever (Lv 2+). */
  readonly doiQuick2x: boolean;
  /** Doi chiller supports dedicated metered Tamarind Chutney ribbon spout (Lv 3). */
  readonly doiChutneySpout: boolean;
}

export function getKitchenEquipmentCapabilities(
  levels: Readonly<Record<KitchenEquipmentId, number>> | undefined,
): KitchenEquipmentCapabilities {
  const rack = levels?.shell_staging_rack ?? 0;
  const fill = levels?.filling_station ?? 0;
  const tok = levels?.tok_dispenser ?? 0;
  const garnish = levels?.garnish_board ?? 0;
  const doi = levels?.doi_chiller ?? 0;

  return {
    shellStageBatchSize: rack >= 3 ? 6 : rack === 2 ? 3 : rack === 1 ? 2 : 0,
    shellCrackBatchSize: rack >= 3 ? 6 : rack === 2 ? 3 : 0,
    fillingStationBatchSize: fill >= 3 ? 6 : fill === 2 ? 3 : fill === 1 ? 2 : 0,
    manualFillBatchSize: fill >= 3 ? 3 : fill === 2 ? 2 : 1,
    fillAnimSpeedMultiplier:
      fill >= 3 ? 0.65 : fill === 2 ? 0.74 : fill === 1 ? 0.84 : 1.0,
    tokQuick1x: tok >= 1,
    tokQuick2x: tok >= 2,
    tokInfusionAssist: tok >= 3,
    garnishBoardBatchSize:
      garnish >= 3 ? 6 : garnish === 2 ? 3 : garnish === 1 ? 2 : 0,
    manualGarnishBatchSize: garnish >= 3 ? 3 : garnish === 2 ? 2 : 1,
    doiQuick1x: doi >= 1,
    doiQuick2x: doi >= 2,
    doiChutneySpout: doi >= 3,
  };
}
