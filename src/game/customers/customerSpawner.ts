import type { FuchkaOrderSpec } from '../prep/recipes';
import { resolveRecipeForOrderSpec } from '../prep/recipeCatalog';
import type { PlayableIngredientId } from '../shop/shopTypes';
import type { CustomerOrder, RecentOrderHistoryEntry } from '../types';
import { CUSTOMER_ROSTER, getCustomerById } from './customerRoster';
import type { CustomerDefinition, CustomerVisitRecord } from './customerTypes';
import { generateCustomerOrder } from './orderGenerator';

export interface SpawnCustomerOptions {
  readonly orderId: number;
  readonly dayNumber: number;
  readonly recentCustomerIds: readonly string[];
  readonly visitRecords: Readonly<Record<string, CustomerVisitRecord>>;
  /** Optional recent shift order history for anti-streak variety protection. */
  readonly recentOrderHistory?: readonly RecentOrderHistoryEntry[];
  /** Optional deterministic RNG in [0, 1) for tests. */
  readonly random?: () => number;
  /** Optional explicit character override (used for first-visit Day 1 greeting). */
  readonly forceCustomerId?: string;
  /** Unlocked playable ingredients — locked seasonings are NEVER requested. */
  readonly unlockedIngredients?: readonly PlayableIngredientId[];
  /** Spawn weight bonus for generous foodies from Neighborhood Foot Traffic upgrade. */
  readonly foodieSpawnBonus?: number;
}

function defaultSeededRandom(seed: number): () => number {
  let state = (seed * 1664525 + 1013904223) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/**
 * Selects the next customer using weighted variety rules:
 * - Never repeats the immediately preceding customer back-to-back.
 * - Strongly discourages repeating anyone from the last 3 arrivals.
 * - Encourages meeting unseen neighbours early while using each character's
 *   individual repeatVisitTendency so regulars return naturally without rigid scripts.
 */
export function selectNextCustomerDefinition(
  options: SpawnCustomerOptions,
): CustomerDefinition {
  if (options.forceCustomerId) {
    return getCustomerById(options.forceCustomerId);
  }

  const rng =
    options.random ??
    defaultSeededRandom(
      options.dayNumber * 997 +
        options.orderId * 131 +
        options.recentCustomerIds.length * 37,
    );

  const lastCustomerId =
    options.recentCustomerIds[options.recentCustomerIds.length - 1] ?? null;
  const recentWindow = new Set(options.recentCustomerIds.slice(-3));
  const extendedWindow = new Set(options.recentCustomerIds.slice(-6));

  const candidates = CUSTOMER_ROSTER.filter((c) => c.id !== lastCustomerId);
  const foodieBonus = Math.max(0, options.foodieSpawnBonus ?? 0);
  const weighted = candidates.map((character) => {
    const record = options.visitRecords[character.id];
    const visits = record?.visitCount ?? 0;
    const repeatTendency = character.behaviorTraits?.repeatVisitTendency ?? 1.0;
    let weight = character.spawnWeight;

    // Penalize characters seen within the last 3 customers so every shift feels lively and varied
    if (recentWindow.has(character.id)) {
      weight *= 0.22;
    } else if (extendedWindow.has(character.id)) {
      weight *= 0.78;
    }

    // Encourage fresh faces first, while regulars return naturally across days
    if (visits === 0) {
      weight *= 1.38;
    } else if (options.dayNumber >= 2) {
      const returnBias = character.isRegular
        ? 1.08 * repeatTendency
        : 0.94 * repeatTendency;
      weight *= returnBias;

      // Gently nudge guests who haven't dropped by in a couple of days
      if (record && options.dayNumber - record.lastVisitDay >= 2) {
        weight *= 1.15;
      }
    }

    if (foodieBonus > 0 && character.tipMultiplier >= 1.1) {
      weight *= 1 + foodieBonus;
    }

    return { character, weight };
  });

  const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
  let cursor = rng() * totalWeight;

  for (const item of weighted) {
    cursor -= item.weight;
    if (cursor <= 0) {
      return item.character;
    }
  }

  return weighted[weighted.length - 1]?.character ?? CUSTOMER_ROSTER[0]!;
}

/**
 * Builds a complete CustomerOrder for a chosen customer definition,
 * honoring their visit history (returning greetings & usual favorites!),
 * personality-driven order variety, day progression, anti-streak guards,
 * and ONLY requesting ingredients that the player has actually unlocked.
 */
export function buildOrderForCustomer(
  character: CustomerDefinition,
  options: {
    readonly orderId: number;
    readonly dayNumber?: number;
    readonly visitRecord?: CustomerVisitRecord;
    readonly recentOrderHistory?: readonly RecentOrderHistoryEntry[];
    readonly random?: () => number;
    readonly unlockedIngredients?: readonly PlayableIngredientId[];
  },
): CustomerOrder {
  return generateCustomerOrder(character, {
    orderId: options.orderId,
    dayNumber: options.dayNumber ?? 1,
    visitRecord: options.visitRecord,
    recentOrderHistory: options.recentOrderHistory,
    unlockedIngredients: options.unlockedIngredients,
    random: options.random,
  });
}

export function spawnNextCustomerOrder(
  options: SpawnCustomerOptions,
): CustomerOrder {
  const character = selectNextCustomerDefinition(options);
  return buildOrderForCustomer(character, {
    orderId: options.orderId,
    dayNumber: options.dayNumber,
    visitRecord: options.visitRecords[character.id],
    recentOrderHistory: options.recentOrderHistory,
    random: options.random,
    unlockedIngredients: options.unlockedIngredients,
  });
}

export function recordCustomerVisit(
  records: Readonly<Record<string, CustomerVisitRecord>>,
  customerId: string,
  tier: 'perfect' | 'good' | 'needs_work',
  dayNumber: number,
  accuracyPercent?: number,
  orderSummary?: string,
  orderSpec?: FuchkaOrderSpec,
): Record<string, CustomerVisitRecord> {
  const prev = records[customerId];
  const prevAccSum = prev?.totalAccuracySum ?? 0;
  const resolvedAccuracy =
    typeof accuracyPercent === 'number' && Number.isFinite(accuracyPercent)
      ? Math.max(0, Math.min(100, Math.round(accuracyPercent)))
      : tier === 'perfect'
        ? 100
        : tier === 'good'
          ? 75
          : 35;

  const dish = orderSpec?.dish ?? prev?.lastDish;
  const recipeId = orderSpec
    ? resolveRecipeForOrderSpec(orderSpec).id
    : prev?.lastRecipeId;
  const spiceLevel = orderSpec?.spiceLevel ?? prev?.lastSpiceLevel;
  const prevDoiVisits = prev?.doiVisitsCount ?? 0;
  const prevClassicVisits = prev?.classicVisitsCount ?? 0;
  const nextDoiVisits =
    orderSpec?.dish === 'doi_fuchka' ? prevDoiVisits + 1 : prevDoiVisits;
  const nextClassicVisits =
    orderSpec?.dish === 'classic_fuchka'
      ? prevClassicVisits + 1
      : prevClassicVisits;

  return {
    ...records,
    [customerId]: {
      customerId,
      visitCount: (prev?.visitCount ?? 0) + 1,
      perfectCount: (prev?.perfectCount ?? 0) + (tier === 'perfect' ? 1 : 0),
      lastTier: tier,
      lastVisitDay: dayNumber,
      totalAccuracySum: prevAccSum + resolvedAccuracy,
      lastOrderSummary: orderSummary ?? prev?.lastOrderSummary,
      ...(dish ? { lastDish: dish } : {}),
      ...(recipeId ? { lastRecipeId: recipeId } : {}),
      ...(spiceLevel ? { lastSpiceLevel: spiceLevel } : {}),
      ...(nextDoiVisits > 0 ? { doiVisitsCount: nextDoiVisits } : {}),
      ...(nextClassicVisits > 0
        ? { classicVisitsCount: nextClassicVisits }
        : {}),
    },
  };
}
