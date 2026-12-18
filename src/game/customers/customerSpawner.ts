import type { FuchkaOrderSpec } from '../prep/recipes';
import { resolveRecipeForOrderSpec } from '../prep/recipeCatalog';
import type { PlayableIngredientId } from '../shop/shopTypes';
import type { CustomerOrder, RecentOrderHistoryEntry } from '../types';
import {
  ALL_SIGNATURE_CUSTOMERS,
  INITIAL_NEIGHBOURHOOD_RESIDENTS,
  resolveCustomerById,
} from './customerRegistry';
import { CUSTOMER_ROSTER, getCustomerById } from './customerRoster';
import {
  FIRST_DYNAMIC_RESIDENT_SEQ,
  createInitialNeighbourhoodState,
  type CustomerDefinition,
  type CustomerVisitRecord,
  type NeighbourhoodPopulationState,
} from './customerTypes';
import { generateCustomerOrder } from './orderGenerator';
import {
  getOrCreateResidentBySequence,
  parseResidentSequenceNumber,
} from './proceduralPopulation';

export interface SpawnCustomerOptions {
  readonly orderId: number;
  readonly dayNumber: number;
  readonly recentCustomerIds: readonly string[];
  readonly visitRecords: Readonly<Record<string, CustomerVisitRecord>>;
  /** Persistent Infinite Neighbourhood expansion tracker (optional for legacy callers). */
  readonly neighbourhoodState?: NeighbourhoodPopulationState;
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

function pickWeightedCandidate(
  items: readonly { readonly character: CustomerDefinition; readonly weight: number }[],
  rng: () => number,
): CustomerDefinition {
  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight <= 0) {
    return items[0]?.character ?? CUSTOMER_ROSTER[0]!;
  }
  let cursor = rng() * totalWeight;
  for (const item of items) {
    cursor -= item.weight;
    if (cursor <= 0) {
      return item.character;
    }
  }
  return items[items.length - 1]?.character ?? CUSTOMER_ROSTER[0]!;
}

/**
 * Updates persistent Infinite Neighbourhood expansion state whenever a dynamic
 * newcomer (`res_0501+`) is spawned into the shop.
 */
export function advanceNeighbourhoodStateForCustomer(
  current: NeighbourhoodPopulationState | undefined,
  customerId: string,
): NeighbourhoodPopulationState {
  const base = current ?? createInitialNeighbourhoodState();
  const seq = parseResidentSequenceNumber(customerId);
  if (seq === null || seq < FIRST_DYNAMIC_RESIDENT_SEQ) {
    return base;
  }

  const alreadyKnown = base.discoveredDynamicResidentIds.includes(customerId);
  const nextSeq = Math.max(base.nextDynamicResidentSeq, seq + 1);
  if (alreadyKnown && nextSeq === base.nextDynamicResidentSeq) {
    return base;
  }

  return {
    ...base,
    nextDynamicResidentSeq: nextSeq,
    discoveredDynamicResidentIds: alreadyKnown
      ? base.discoveredDynamicResidentIds
      : [...base.discoveredDynamicResidentIds, customerId],
  };
}

/**
 * Resolves the next dynamic newcomer sequence number from state and visit history,
 * guaranteeing deterministic expansion even if a caller omitted `neighbourhoodState`.
 */
function resolveNextDynamicSequence(
  options: SpawnCustomerOptions,
): number {
  let maxSeq =
    options.neighbourhoodState?.nextDynamicResidentSeq ??
    FIRST_DYNAMIC_RESIDENT_SEQ;
  for (const id of Object.keys(options.visitRecords)) {
    const seq = parseResidentSequenceNumber(id);
    if (seq !== null && seq >= maxSeq) {
      maxSeq = seq + 1;
    }
  }
  for (const id of options.recentCustomerIds) {
    const seq = parseResidentSequenceNumber(id);
    if (seq !== null && seq >= maxSeq) {
      maxSeq = seq + 1;
    }
  }
  return Math.max(FIRST_DYNAMIC_RESIDENT_SEQ, maxSeq);
}

/**
 * Selects the next customer from the Living Infinite Neighbourhood:
 *  - 48 Signature Regulars (12 original hand-illustrated + 36 curated modular)
 *  - 500 Persistent Initial Neighbourhood Residents (res_0001..res_0500)
 *  - Infinite Dynamic Newcomers (res_0501+) introduced organically as the neighbourhood grows
 *
 * Guarantees:
 *  - Never repeats the immediately preceding customer back-to-back.
 *  - Balances familiar returning regulars/residents with fresh undiscovered neighbours.
 *  - Good prior service makes guests return more warmly; poor service cools repeat chance.
 *  - Preserves O(1)-fast selection even across 548+ residents.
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

  const safeDay = Math.max(1, Math.floor(options.dayNumber));
  const lastCustomerId =
    options.recentCustomerIds[options.recentCustomerIds.length - 1] ?? null;
  const recentWindow = new Set(options.recentCustomerIds.slice(-4));
  const extendedWindow = new Set(options.recentCustomerIds.slice(-7));
  const foodieBonus = Math.max(0, options.foodieSpawnBonus ?? 0);

  // 1. Gather eligible returning customers (both Signature Regulars & previously met Residents/Newcomers)
  const metCandidates: CustomerDefinition[] = [];
  let totalMetCount = 0;
  for (const [id, rec] of Object.entries(options.visitRecords)) {
    if (!rec || rec.visitCount <= 0) continue;
    totalMetCount += 1;
    if (id === lastCustomerId) continue;
    const def = resolveCustomerById(id);
    if (def) {
      metCandidates.push(def);
    }
  }

  // 2. Gather unseen Signature Regulars (48 total)
  const unseenSignatures = ALL_SIGNATURE_CUSTOMERS.filter(
    (c) => c.id !== lastCustomerId && (options.visitRecords[c.id]?.visitCount ?? 0) === 0,
  );

  // 3. Gather unseen Initial Neighbourhood Residents (500 total)
  const unseenInitialResidents = INITIAL_NEIGHBOURHOOD_RESIDENTS.filter(
    (c) => c.id !== lastCustomerId && (options.visitRecords[c.id]?.visitCount ?? 0) === 0,
  );

  // 4. Choose natural arrival bucket: Returning Familiar vs Fresh Face
  const baseReturnProb =
    metCandidates.length === 0
      ? 0
      : safeDay === 1
        ? metCandidates.length >= 4
          ? 0.1
          : 0
        : safeDay <= 3
          ? 0.28
          : safeDay <= 7
            ? 0.36
            : 0.42;

  const returnRoll = rng();
  if (metCandidates.length > 0 && returnRoll < baseReturnProb) {
    const weightedReturning = metCandidates.map((character) => {
      const rec = options.visitRecords[character.id];
      const repeatTendency = character.behaviorTraits?.repeatVisitTendency ?? 1.0;
      let weight = character.spawnWeight * repeatTendency;

      // Signature regulars anchor the neighbourhood's recurring heartbeat while met residents also return naturally
      if (character.populationTier === 'signature' || character.isRegular) {
        weight *= 1.45;
      }

      // Honest service-memory weighting: great visits invite quicker returns; rough visits take a breather
      if (rec?.lastTier === 'perfect') {
        weight *= 1.28;
      } else if (rec?.lastTier === 'needs_work') {
        weight *= 0.62;
      }

      // Gently invite guests who haven't dropped by in a couple of days
      if (rec) {
        const gap = safeDay - rec.lastVisitDay;
        if (gap >= 5) {
          weight *= 1.38;
        } else if (gap >= 2) {
          weight *= 1.18;
        }
      }

      if (recentWindow.has(character.id)) {
        weight *= 0.14;
      } else if (extendedWindow.has(character.id)) {
        weight *= 0.62;
      }

      if (foodieBonus > 0 && character.tipMultiplier >= 1.1) {
        weight *= 1 + foodieBonus;
      }

      return { character, weight };
    });

    return pickWeightedCandidate(weightedReturning, rng);
  }

  // 5. Fresh arrival bucket: blend Undiscovered Signature Regulars, 500 Initial Residents, and Dynamic Newcomers (res_0501+)
  const shouldIntroduceDynamicNewcomer =
    unseenInitialResidents.length === 0 ||
    ((safeDay >= 8 || totalMetCount >= 40) &&
      rng() < (safeDay >= 20 ? 0.14 : 0.08));

  if (shouldIntroduceDynamicNewcomer) {
    const nextSeq = resolveNextDynamicSequence(options);
    const newcomer = getOrCreateResidentBySequence(nextSeq);
    if (newcomer.id !== lastCustomerId) {
      return newcomer;
    }
    return getOrCreateResidentBySequence(nextSeq + 1);
  }

  // Balance signature regulars (~44% early, ~30% later) with 500 local residents (~56% early, ~70% later)
  const signatureShare = safeDay <= 4 ? 0.44 : 0.3;
  if (
    unseenSignatures.length > 0 &&
    (unseenInitialResidents.length === 0 || rng() < signatureShare)
  ) {
    const weightedSigs = unseenSignatures.map((character) => {
      let weight = character.spawnWeight;
      // On Days 1-2 give classic 12 cast a gentle welcome nudge alongside new modular signatures
      if (safeDay <= 2 && !character.visuals.modularAppearance) {
        weight *= 1.35;
      }
      if (recentWindow.has(character.id)) {
        weight *= 0.2;
      }
      if (foodieBonus > 0 && character.tipMultiplier >= 1.1) {
        weight *= 1 + foodieBonus;
      }
      return { character, weight };
    });
    return pickWeightedCandidate(weightedSigs, rng);
  }

  // Stratified O(1) weighted draw from unseen 500-resident initial neighbourhood
  if (unseenInitialResidents.length > 0) {
    const sampleSize = Math.min(24, unseenInitialResidents.length);
    const step = Math.max(1, Math.floor(unseenInitialResidents.length / sampleSize));
    const offset = Math.floor(rng() * unseenInitialResidents.length);
    const sampled: { readonly character: CustomerDefinition; readonly weight: number }[] = [];

    for (let i = 0; i < sampleSize; i += 1) {
      const idx = (offset + i * step) % unseenInitialResidents.length;
      const character = unseenInitialResidents[idx]!;
      let weight = character.spawnWeight;
      if (foodieBonus > 0 && character.tipMultiplier >= 1.1) {
        weight *= 1 + foodieBonus;
      }
      sampled.push({ character, weight });
    }
    return pickWeightedCandidate(sampled, rng);
  }

  // Ultimate fallback: mint the next dynamic resident so the neighbourhood never exhausts!
  return getOrCreateResidentBySequence(resolveNextDynamicSequence(options));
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
