import type { PlayableIngredientId } from '../shop/shopTypes';
import type { CustomerOrder } from '../types';
import { CUSTOMER_ROSTER, getCustomerById } from './customerRoster';
import type { CustomerDefinition, CustomerVisitRecord } from './customerTypes';
import { generateCustomerOrder } from './orderGenerator';

export interface SpawnCustomerOptions {
  readonly orderId: number;
  readonly dayNumber: number;
  readonly recentCustomerIds: readonly string[];
  readonly visitRecords: Readonly<Record<string, CustomerVisitRecord>>;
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
 * - Slightly favors unseen characters early on while letting regulars return naturally.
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

  const candidates = CUSTOMER_ROSTER.filter((c) => c.id !== lastCustomerId);
  const foodieBonus = Math.max(0, options.foodieSpawnBonus ?? 0);
  const weighted = candidates.map((character) => {
    const visits = options.visitRecords[character.id]?.visitCount ?? 0;
    let weight = character.spawnWeight;

    // Penalize characters seen within the last 3 customers so every shift feels lively and varied
    if (recentWindow.has(character.id)) {
      weight *= 0.22;
    }

    // Encourage fresh faces first, while regulars stay cozy and frequent across days
    if (visits === 0) {
      weight *= 1.35;
    } else if (character.isRegular && options.dayNumber >= 2) {
      weight *= 1.15;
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
 * personality-driven order variety, day progression, and ONLY requesting
 * seasonings that the player has actually unlocked.
 */
export function buildOrderForCustomer(
  character: CustomerDefinition,
  options: {
    readonly orderId: number;
    readonly dayNumber?: number;
    readonly visitRecord?: CustomerVisitRecord;
    readonly random?: () => number;
    readonly unlockedIngredients?: readonly PlayableIngredientId[];
  },
): CustomerOrder {
  return generateCustomerOrder(character, {
    orderId: options.orderId,
    dayNumber: options.dayNumber ?? 1,
    visitRecord: options.visitRecord,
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
    },
  };
}
