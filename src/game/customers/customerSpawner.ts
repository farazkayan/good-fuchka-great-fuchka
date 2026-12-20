import type { FuchkaOrderSpec } from '../prep/recipes';
import { resolveRecipeForOrderSpec } from '../prep/recipeCatalog';
import type { PlayableIngredientId } from '../shop/shopTypes';
import type { CustomerOrder, RecentOrderHistoryEntry } from '../types';
import {
  CANONICAL_CUSTOMERS,
  isCanonicalCustomerId,
  resolveCustomerById,
} from './customerRegistry';
import {
  createInitialNeighbourhoodState,
  type CustomerDefinition,
  type CustomerVisitRecord,
  type NeighbourhoodPopulationState,
} from './customerTypes';
import { generateCustomerOrder } from './orderGenerator';

export interface SpawnCustomerOptions {
  readonly orderId: number;
  readonly dayNumber: number;
  readonly recentCustomerIds: readonly string[];
  /** Every customer ID who has already appeared during `dayNumber` (served or walked away). */
  readonly todayCustomerIds?: readonly string[];
  readonly visitRecords: Readonly<Record<string, CustomerVisitRecord>>;
  readonly neighbourhoodState?: NeighbourhoodPopulationState;
  readonly recentOrderHistory?: readonly RecentOrderHistoryEntry[];
  readonly random?: () => number;
  readonly forceCustomerId?: string;
  readonly unlockedIngredients?: readonly PlayableIngredientId[];
  readonly foodieSpawnBonus?: number;
}

function defaultSeededRandom(seed: number): () => number {
  let state = (seed * 1664525 + 1013904223) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function pickWeightedCandidate(
  items: readonly {
    readonly character: CustomerDefinition;
    readonly weight: number;
  }[],
  rng: () => number,
): CustomerDefinition {
  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight <= 0) {
    return items[0]?.character ?? CANONICAL_CUSTOMERS[0]!;
  }
  let cursor = rng() * totalWeight;
  for (const item of items) {
    cursor -= item.weight;
    if (cursor <= 0) {
      return item.character;
    }
  }
  return items[items.length - 1]?.character ?? CANONICAL_CUSTOMERS[0]!;
}

/**
 * Preserved no-op state pass-through for save compatibility: the canonical
 * 180-character neighbourhood no longer mints unbounded `res_0501+` identities.
 */
export function advanceNeighbourhoodStateForCustomer(
  current: NeighbourhoodPopulationState | undefined,
  _customerId: string,
): NeighbourhoodPopulationState {
  return current ?? createInitialNeighbourhoodState();
}

/**
 * Selects the next live customer STRICTLY from the 180 user-authored canonical
 * identities (`FACE_001`–`FACE_180`).
 *
 * Guarantees:
 *  - Only canonical FACE_001–FACE_180 identities can ever be selected.
 *  - Never repeats any customer within the same day (unless all 180 have visited that day).
 *  - Never repeats the immediately preceding customer back-to-back across day boundaries.
 *  - Balances familiar returning neighbours with undiscovered canonical residents.
 *  - Once all 180 residents have been met, continues bringing canonical residents
 *    back organically with service-memory weighting and cooldown spacing.
 *  - Retired IDs (`res_*`, `sig_*`, old placeholder cast) are strictly excluded.
 */
export function selectNextCustomerDefinition(
  options: SpawnCustomerOptions,
): CustomerDefinition {
  if (options.forceCustomerId) {
    return resolveCustomerById(options.forceCustomerId);
  }

  const rng =
    options.random ??
    defaultSeededRandom(
      options.dayNumber * 997 +
        options.orderId * 131 +
        options.recentCustomerIds.length * 37,
    );

  const safeDay = Math.max(1, Math.floor(options.dayNumber));
  const lastCustomerId =
    options.recentCustomerIds[options.recentCustomerIds.length - 1] ?? null;
  const recentWindow = new Set(options.recentCustomerIds.slice(-6));
  const extendedWindow = new Set(options.recentCustomerIds.slice(-14));
  const foodieBonus = Math.max(0, options.foodieSpawnBonus ?? 0);

  // Build strict same-day exclusion set: anyone who already appeared or completed an order today
  const visitedToday = new Set<string>(options.todayCustomerIds ?? []);
  for (const [id, rec] of Object.entries(options.visitRecords)) {
    if (rec && rec.visitCount > 0 && rec.lastVisitDay === safeDay) {
      visitedToday.add(id);
    }
  }
  const isBlocked = (id: string): boolean =>
    id === lastCustomerId || visitedToday.has(id);

  // 1. Gather eligible returning canonical residents (strictly excluding retired IDs & anyone already seen today)
  const metCandidates: CustomerDefinition[] = [];
  for (const [id, rec] of Object.entries(options.visitRecords)) {
    if (!rec || rec.visitCount <= 0) continue;
    if (isBlocked(id)) continue;
    if (!isCanonicalCustomerId(id)) continue;
    metCandidates.push(resolveCustomerById(id));
  }

  // 2. Gather undiscovered canonical residents from FACE_001–FACE_180 (excluding anyone already seen today)
  const unseenCanonical = CANONICAL_CUSTOMERS.filter(
    (c) =>
      !isBlocked(c.id) &&
      (options.visitRecords[c.id]?.visitCount ?? 0) === 0,
  );

  // 3. Choose returning canonical visitor vs. undiscovered canonical resident
  const baseReturnProb =
    unseenCanonical.length === 0
      ? 1.0
      : metCandidates.length === 0
        ? 0
        : safeDay === 1
          ? metCandidates.length >= 4
            ? 0.12
            : 0
          : safeDay <= 3
            ? 0.3
            : safeDay <= 7
              ? 0.38
              : 0.45;

  if (metCandidates.length > 0 && rng() < baseReturnProb) {
    const weightedReturning = metCandidates.map((character) => {
      const rec = options.visitRecords[character.id];
      const repeatTendency = character.behaviorTraits.repeatVisitTendency;
      let weight = character.spawnWeight * repeatTendency;

      if (character.isRegular) {
        weight *= 1.25;
      }

      // Honest service-memory weighting
      if (rec?.lastTier === 'perfect') {
        weight *= 1.28;
      } else if (rec?.lastTier === 'needs_work') {
        weight *= 0.62;
      }

      if (rec) {
        const gap = safeDay - rec.lastVisitDay;
        if (gap >= 5) {
          weight *= 1.4;
        } else if (gap >= 2) {
          weight *= 1.18;
        }
      }

      if (recentWindow.has(character.id)) {
        weight *= 0.12;
      } else if (extendedWindow.has(character.id)) {
        weight *= 0.58;
      }

      if (foodieBonus > 0 && character.tipMultiplier >= 1.1) {
        weight *= 1 + foodieBonus;
      }

      return { character, weight };
    });

    return pickWeightedCandidate(weightedReturning, rng);
  }

  // 4. Draw from undiscovered canonical FACE_001–FACE_180 residents
  if (unseenCanonical.length > 0) {
    const weightedUnseen = unseenCanonical.map((character) => {
      let weight = character.spawnWeight;
      if (recentWindow.has(character.id)) {
        weight *= 0.15;
      }
      if (foodieBonus > 0 && character.tipMultiplier >= 1.1) {
        weight *= 1 + foodieBonus;
      }
      return { character, weight };
    });
    return pickWeightedCandidate(weightedUnseen, rng);
  }

  // 5. Fallback when all eligible pools are exhausted: still avoid today's visitors unless all 180 visited today
  const notVisitedTodayPool = CANONICAL_CUSTOMERS.filter((c) => !isBlocked(c.id));
  const fallbackPool =
    notVisitedTodayPool.length > 0
      ? notVisitedTodayPool
      : CANONICAL_CUSTOMERS.filter((c) => c.id !== lastCustomerId);
  const idx = Math.floor(rng() * fallbackPool.length);
  return fallbackPool[idx] ?? CANONICAL_CUSTOMERS[0]!;
}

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
