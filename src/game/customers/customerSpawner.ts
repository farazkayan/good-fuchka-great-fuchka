import type { PlayableIngredientId } from '../shop/shopTypes';
import type { CustomerOrder } from '../types';
import { CUSTOMER_ROSTER, getCustomerById } from './customerRoster';
import type { CustomerDefinition, CustomerVisitRecord } from './customerTypes';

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

function pickFrom<T>(items: readonly T[], rng: () => number): T {
  const idx = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[idx] ?? items[0]!;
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
 * honoring their visit history (returning greetings!), personality dialogue pools,
 * and ONLY requesting seasonings that the player has actually unlocked.
 */
export function buildOrderForCustomer(
  character: CustomerDefinition,
  options: {
    readonly orderId: number;
    readonly visitRecord?: CustomerVisitRecord;
    readonly random?: () => number;
    readonly unlockedIngredients?: readonly PlayableIngredientId[];
  },
): CustomerOrder {
  const rng =
    options.random ??
    defaultSeededRandom(options.orderId * 277 + character.id.length * 53);

  const visitCount = options.visitRecord?.visitCount ?? 0;
  const variant = pickFrom(character.orderVariants, rng);

  const useReturningLine =
    visitCount >= 1 &&
    variant.returningRequestLines &&
    variant.returningRequestLines.length > 0;

  let requestDialogue = useReturningLine
    ? pickFrom(variant.returningRequestLines!, rng)
    : pickFrom(variant.requestLines, rng);
  let clarificationDialogue = variant.clarificationLine;
  let summary = variant.summary;

  const unlocked = options.unlockedIngredients ?? [];
  const hasBhajaUnlocked = unlocked.includes('bhaja_masala');
  const hasSaltUnlocked = unlocked.includes('black_salt');

  const includeBhajaMasala = hasBhajaUnlocked && rng() < 0.55;
  const includeBlackSalt = hasSaltUnlocked && rng() < 0.5;

  const seasoningAddOns: string[] = [];
  if (includeBhajaMasala) {
    seasoningAddOns.push('roasted Bhaja Masala');
  }
  if (includeBlackSalt) {
    seasoningAddOns.push('a pinch of Bit Lobon');
  }

  if (seasoningAddOns.length > 0) {
    const joined = seasoningAddOns.join(' and ');
    requestDialogue = `${requestDialogue} Oh, and add ${joined}!`;
    clarificationDialogue = `${clarificationDialogue} Don't forget ${joined}!`;
    summary = `${summary} + ${includeBhajaMasala && includeBlackSalt ? 'Bhaja Masala & Bit Lobon' : includeBhajaMasala ? 'Bhaja Masala' : 'Bit Lobon'}`;
  }

  return {
    id: Math.max(1, Math.floor(options.orderId)),
    customerId: character.id,
    customerName: character.name,
    customerTag: character.titleTag,
    isReturningCustomer: visitCount >= 1,
    summary,
    requestDialogue,
    clarificationDialogue,
    waitingDialogue: pickFrom(character.waitingLines, rng),
    readyDialogue: pickFrom(character.readyLines, rng),
    spec: {
      ...variant.spec,
      ...(includeBhajaMasala ? { includeBhajaMasala: true } : {}),
      ...(includeBlackSalt ? { includeBlackSalt: true } : {}),
    },
  };
}

export function spawnNextCustomerOrder(
  options: SpawnCustomerOptions,
): CustomerOrder {
  const character = selectNextCustomerDefinition(options);
  return buildOrderForCustomer(character, {
    orderId: options.orderId,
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
): Record<string, CustomerVisitRecord> {
  const prev = records[customerId];
  return {
    ...records,
    [customerId]: {
      customerId,
      visitCount: (prev?.visitCount ?? 0) + 1,
      perfectCount: (prev?.perfectCount ?? 0) + (tier === 'perfect' ? 1 : 0),
      lastTier: tier,
      lastVisitDay: dayNumber,
    },
  };
}
