import type {
  ChutneyPreference,
  DoiPreference,
  FuchkaOrderSpec,
  SpicePreference,
  TokPreference,
} from '../prep/recipes';
import { resolveRecipeForOrderSpec } from '../prep/recipeCatalog';
import { isDoiFuchkaUnlocked } from '../shop/shopManager';
import type { PlayableIngredientId } from '../shop/shopTypes';
import type { CustomerOrder, RecentOrderHistoryEntry } from '../types';
import {
  getPersonalityProfile,
  ORDER_COMPLEXITY_DISTRIBUTION,
  type CustomerPersonalityProfile,
  type OrderComplexity,
  type OrderComplexityClass,
} from './customerPersonalities';
import type { CustomerDefinition, CustomerVisitRecord } from './customerTypes';

export interface GenerateOrderOptions {
  readonly orderId: number;
  readonly dayNumber: number;
  readonly visitRecord?: CustomerVisitRecord;
  readonly recentOrderHistory?: readonly RecentOrderHistoryEntry[];
  readonly unlockedIngredients?: readonly PlayableIngredientId[];
  readonly random?: () => number;
}

export interface GeneratedOrderSpecResult {
  readonly spec: FuchkaOrderSpec;
  readonly complexity: OrderComplexity;
  readonly orderCategory: OrderComplexityClass;
  readonly isUsualOrder: boolean;
}

export interface OrderValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

const PIECE_WORDS: Readonly<Record<number, string>> = {
  3: 'three',
  4: 'four',
  5: 'five',
  6: 'six',
};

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
 * Validates that an order spec is culinary-coherent, playable with current
 * kitchen mechanics, and strictly respects unlocked ingredients when supplied.
 */
export function validateOrderSpec(
  spec: FuchkaOrderSpec,
  unlockedIngredients?: readonly PlayableIngredientId[],
): OrderValidationResult {
  const errors: string[] = [];

  if (
    !Number.isInteger(spec.pieceCount) ||
    spec.pieceCount < 3 ||
    spec.pieceCount > 6
  ) {
    errors.push(`Invalid pieceCount: ${String(spec.pieceCount)} (must be 3..6)`);
  }

  if (
    spec.spiceLevel !== 'mild' &&
    spec.spiceLevel !== 'medium' &&
    spec.spiceLevel !== 'spicy'
  ) {
    errors.push(`Invalid spiceLevel: ${String(spec.spiceLevel)}`);
  }

  const isDoi = spec.dish === 'doi_fuchka';
  if (isDoi) {
    if (unlockedIngredients && !isDoiFuchkaUnlocked(unlockedIngredients)) {
      errors.push('Doi Fuchka requested while Doi Fuchka menu is locked');
    }
    if (spec.includeEgg) errors.push('Boiled egg is not compatible with Doi Fuchka');
    if (spec.includeMustardOil) {
      errors.push('Mustard oil is not compatible with Doi Fuchka');
    }
    if (spec.includeNagaChili) {
      errors.push('Naga chili is not compatible with Doi Fuchka');
    }
    if (spec.includeLime || spec.includeMint || spec.includeKhejurGur) {
      errors.push('Tok infusions are not compatible with Doi Fuchka');
    }
    if (
      unlockedIngredients &&
      spec.includeSev &&
      !unlockedIngredients.includes('sev_bhujia')
    ) {
      errors.push('Crunchy Sev requested while locked');
    }
    if (
      unlockedIngredients &&
      spec.includeCucumber &&
      !unlockedIngredients.includes('crisp_cucumber')
    ) {
      errors.push('Crisp Cucumber requested while locked');
    }
  } else {
    if (spec.includeSev) {
      errors.push('Crunchy Sev is only valid on Doi Fuchka platters');
    }
    if (spec.includeCucumber) {
      errors.push('Crisp Cucumber is only valid on Doi Fuchka platters');
    }
    if (spec.doiLevel || spec.chutneyLevel) {
      errors.push('Sweet Doi and Tamarind Chutney belong only to Doi Fuchka');
    }
    const infusionCount =
      (spec.includeLime ? 1 : 0) +
      (spec.includeMint ? 1 : 0) +
      (spec.includeKhejurGur ? 1 : 0);
    if (infusionCount > 1) {
      errors.push('At most one tok infusion is allowed per Classic Fuchka order');
    }
    if (spec.includeNagaChili && spec.spiceLevel === 'mild') {
      errors.push('Sylheti Naga chili cannot pair with mild spice');
    }
    if (unlockedIngredients) {
      if (spec.includeEgg && !unlockedIngredients.includes('boiled_egg')) {
        errors.push('Boiled Egg requested while locked');
      }
      if (
        spec.includeMustardOil &&
        !unlockedIngredients.includes('mustard_oil')
      ) {
        errors.push('Mustard Oil requested while locked');
      }
      if (
        spec.includeNagaChili &&
        !unlockedIngredients.includes('naga_chili')
      ) {
        errors.push('Naga Chili requested while locked');
      }
      if (spec.includeLime && !unlockedIngredients.includes('lime')) {
        errors.push('Fresh Lime requested while locked');
      }
      if (spec.includeMint && !unlockedIngredients.includes('fresh_mint')) {
        errors.push('Fresh Mint requested while locked');
      }
      if (
        spec.includeKhejurGur &&
        !unlockedIngredients.includes('khejur_gur')
      ) {
        errors.push('Khejur Gur requested while locked');
      }
    }
  }

  if (unlockedIngredients) {
    if (
      spec.includeBhajaMasala &&
      !unlockedIngredients.includes('bhaja_masala')
    ) {
      errors.push('Bhaja Masala requested while locked');
    }
    if (spec.includeBlackSalt && !unlockedIngredients.includes('black_salt')) {
      errors.push('Bit Lobon requested while locked');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Computes the intrinsic complexity tier (legacy 3-tier API) of a FuchkaOrderSpec
 * based on how many non-standard customizations or exclusions the player must track.
 */
export function classifyOrderComplexity(spec: FuchkaOrderSpec): OrderComplexity {
  let points = 0;
  if (spec.dish === 'doi_fuchka') points += 1;
  if (spec.pieceCount === 3 || spec.pieceCount === 5) points += 1;
  if (!spec.includeOnion) points += 1;
  if (!spec.includeCilantro) points += 1;
  if (spec.spiceLevel === 'spicy' || spec.spiceLevel === 'mild') points += 1;
  if (spec.dish === 'doi_fuchka') {
    if (spec.doiLevel === 'extra') points += 1;
    if (spec.chutneyLevel === 'extra') points += 1;
    if (spec.includeSev) points += 1;
    if (spec.includeCucumber) points += 1;
  } else {
    if (spec.tokLevel === 'extra') points += 1;
  }
  if (spec.includeBhajaMasala) points += 1;
  if (spec.includeBlackSalt) points += 1;
  if (spec.includeEgg) points += 1;
  if (spec.includeMustardOil) points += 1;
  if (spec.includeNagaChili) points += 1;
  if (spec.includeLime || spec.includeMint || spec.includeKhejurGur) points += 1;

  if (points <= 1) return 'simple';
  if (points <= 3) return 'moderate';
  return 'particular';
}

/**
 * Classifies a spec into one of the four Task 016.5 order complexity classes:
 * simple | customised | complex | specialty.
 */
export function classifyOrderCategory(
  spec: FuchkaOrderSpec,
): OrderComplexityClass {
  const hasSpecialtyIngredient = Boolean(
    spec.includeEgg ||
      spec.includeMustardOil ||
      spec.includeNagaChili ||
      spec.includeLime ||
      spec.includeMint ||
      spec.includeKhejurGur ||
      spec.includeSev ||
      spec.includeCucumber,
  );
  if (hasSpecialtyIngredient) {
    return 'specialty';
  }

  let modifiers = 0;
  if (spec.pieceCount === 3 || spec.pieceCount === 5) modifiers += 1;
  if (!spec.includeOnion) modifiers += 1;
  if (!spec.includeCilantro) modifiers += 1;
  if (spec.spiceLevel === 'spicy') modifiers += 1;
  if (spec.dish === 'doi_fuchka') {
    if (spec.doiLevel === 'extra') modifiers += 1;
    if (spec.chutneyLevel === 'extra') modifiers += 1;
  } else if (spec.tokLevel === 'extra') {
    modifiers += 1;
  }
  if (spec.includeBhajaMasala) modifiers += 1;
  if (spec.includeBlackSalt) modifiers += 1;

  if (modifiers === 0) return 'simple';
  if (modifiers <= 2) return 'customised';
  return 'complex';
}

/**
 * Selects target order complexity (3-tier) using day progression + customer personality
 * so Day 1 feels welcoming and later days layer in richer combinations while
 * still keeping straightforward orders in the mix.
 */
export function selectTargetComplexity(
  dayNumber: number,
  personality: CustomerPersonalityProfile,
  rng: () => number,
): OrderComplexity {
  const safeDay = Math.max(1, Math.floor(dayNumber));
  const roll = rng();

  if (safeDay === 1) {
    if (personality.id === 'first_timer') return 'simple';
    const modChance = personality.preferredComplexity === 'particular' ? 0.35 : 0.25;
    return roll < modChance ? 'moderate' : 'simple';
  }

  if (safeDay <= 3) {
    const partChance =
      personality.preferredComplexity === 'particular'
        ? 0.28
        : personality.preferredComplexity === 'moderate'
          ? 0.14
          : 0.08;
    const modChance =
      personality.preferredComplexity === 'simple' ? 0.35 : 0.48;
    if (roll < partChance) return 'particular';
    if (roll < partChance + modChance) return 'moderate';
    return 'simple';
  }

  const partChance =
    personality.preferredComplexity === 'particular'
      ? 0.48
      : personality.preferredComplexity === 'moderate'
        ? 0.28
        : 0.16;
  const modChance = 0.42;
  if (roll < partChance) return 'particular';
  if (roll < partChance + modChance) return 'moderate';
  return 'simple';
}

/**
 * Selects a 4-class target complexity category using the central day-progression
 * distribution, personality + character complexity affinity, and anti-streak
 * safeguards so consecutive heavy puzzle orders never exhaust the player.
 */
export function selectTargetComplexityClass(params: {
  readonly dayNumber: number;
  readonly personality: CustomerPersonalityProfile;
  readonly character: CustomerDefinition;
  readonly recentOrderHistory?: readonly RecentOrderHistoryEntry[];
  readonly hasSpecialtyAvailable: boolean;
  readonly rng: () => number;
}): OrderComplexityClass {
  const {
    dayNumber,
    personality,
    character,
    recentOrderHistory,
    hasSpecialtyAvailable,
    rng,
  } = params;
  const safeDay = Math.max(1, Math.floor(dayNumber));

  const base =
    safeDay === 1
      ? ORDER_COMPLEXITY_DISTRIBUTION.day1
      : safeDay <= 3
        ? ORDER_COMPLEXITY_DISTRIBUTION.earlyDays
        : safeDay <= 6
          ? ORDER_COMPLEXITY_DISTRIBUTION.midDays
          : ORDER_COMPLEXITY_DISTRIBUTION.establishedDays;

  let simple = base.simple;
  let customised = base.customised;
  let complex = base.complex;
  let specialty = hasSpecialtyAvailable ? base.specialty : 0;

  // Fold unavailable specialty share gently into simple & customised
  if (!hasSpecialtyAvailable && base.specialty > 0) {
    simple += base.specialty * 0.45;
    customised += base.specialty * 0.4;
    complex += base.specialty * 0.15;
  }

  // Apply gentle personality + individual character complexity affinity
  const affinity = character.behaviorTraits?.complexityAffinity ?? 1.0;
  if (personality.preferredComplexity === 'simple') {
    simple *= 1.25;
    complex *= 0.65;
  } else if (personality.preferredComplexity === 'particular') {
    simple *= 0.72;
    complex *= 1.35;
    specialty *= 1.2;
  }
  complex *= affinity;
  specialty *= 0.85 + 0.3 * (character.behaviorTraits?.curiosityLevel ?? 0.5);

  // Anti-streak guard: after 2 heavy orders in a row, breathe with a simpler plate
  const recent = recentOrderHistory ?? [];
  const lastTwo = recent.slice(-2);
  const heavyStreak =
    lastTwo.length === 2 &&
    lastTwo.every(
      (entry) =>
        entry.complexity === 'particular' ||
        entry.orderCategory === 'complex' ||
        entry.orderCategory === 'specialty',
    );
  if (heavyStreak) {
    simple += 0.55;
    customised += 0.25;
    complex *= 0.25;
    specialty *= 0.35;
  }

  // Keep Day 1 first-timers warmly accessible
  if (safeDay === 1 && personality.id === 'first_timer') {
    return 'simple';
  }

  const total = simple + customised + complex + specialty;
  const roll = rng() * total;
  if (roll < simple) return 'simple';
  if (roll < simple + customised) return 'customised';
  if (roll < simple + customised + complex) return 'complex';
  return 'specialty';
}

function hasAnySpecialtyIngredient(
  unlocked: readonly PlayableIngredientId[],
): boolean {
  return (
    unlocked.includes('boiled_egg') ||
    unlocked.includes('mustard_oil') ||
    unlocked.includes('naga_chili') ||
    unlocked.includes('lime') ||
    unlocked.includes('fresh_mint') ||
    unlocked.includes('khejur_gur') ||
    unlocked.includes('sev_bhujia') ||
    unlocked.includes('crisp_cucumber')
  );
}

/**
 * Generates an authoritative FuchkaOrderSpec strictly constrained to currently
 * supported mechanics and unlocked ingredients, with natural dish parity,
 * returning usuals for both Classic and Doi Fuchka, and anti-streak pacing.
 */
export function generateOrderSpecForCustomer(
  character: CustomerDefinition,
  options: {
    readonly dayNumber: number;
    readonly visitCount: number;
    readonly visitRecord?: CustomerVisitRecord;
    readonly recentOrderHistory?: readonly RecentOrderHistoryEntry[];
    readonly unlockedIngredients?: readonly PlayableIngredientId[];
    readonly random: () => number;
  },
): GeneratedOrderSpecResult {
  const {
    dayNumber,
    visitCount,
    visitRecord,
    recentOrderHistory,
    random: rng,
  } = options;
  const personality = getPersonalityProfile(character.personalityId);
  const prefs = character.preferences;
  const traits = character.behaviorTraits;
  const unlocked = options.unlockedIngredients ?? [];
  const hasBhaja = unlocked.includes('bhaja_masala');
  const hasSalt = unlocked.includes('black_salt');
  const hasEgg = unlocked.includes('boiled_egg');
  const hasMustard = unlocked.includes('mustard_oil');
  const hasLime = unlocked.includes('lime');
  const hasMint = unlocked.includes('fresh_mint');
  const hasGur = unlocked.includes('khejur_gur');
  const hasNaga = unlocked.includes('naga_chili');
  const hasDoiFuchka = isDoiFuchkaUnlocked(unlocked);
  const hasSev = unlocked.includes('sev_bhujia');
  const hasCucumber = unlocked.includes('crisp_cucumber');

  const safeDay = Math.max(1, Math.floor(dayNumber));
  const targetClass = selectTargetComplexityClass({
    dayNumber: safeDay,
    personality,
    character,
    recentOrderHistory,
    hasSpecialtyAvailable: hasAnySpecialtyIngredient(unlocked),
    rng,
  });

  // Dish family choice (strictly only Doi Fuchka once unlocked!)
  let doiChance = 0;
  if (hasDoiFuchka) {
    if (prefs.preferredDish === 'doi_fuchka') {
      doiChance = 0.62;
    } else if (prefs.preferredDish === 'either' || prefs.likesDoiFuchka) {
      doiChance = 0.48;
    } else {
      doiChance = 0.2;
    }

    // Curious returning guests who had Classic last time are slightly likelier to try Doi
    if (
      visitRecord?.lastDish === 'classic_fuchka' &&
      (traits?.curiosityLevel ?? 0.5) >= 0.65
    ) {
      doiChance += 0.1;
    }

    // Anti-dish-streak guard across recent 3 orders
    const lastThree = (recentOrderHistory ?? []).slice(-3);
    if (lastThree.length === 3) {
      if (lastThree.every((e) => e.dish === 'classic_fuchka')) {
        doiChance += 0.22;
      } else if (lastThree.every((e) => e.dish === 'doi_fuchka')) {
        doiChance -= 0.25;
      }
    }
    doiChance = Math.max(0.08, Math.min(0.82, doiChance));
  }

  if (hasDoiFuchka && rng() < doiChance) {
    const canBeDoiUsual =
      visitCount >= 1 &&
      (prefs.preferredDish === 'doi_fuchka' ||
        (visitRecord?.doiVisitsCount ?? 0) >= 1) &&
      rng() < personality.favoriteOrderChance * 0.85;

    let pieceCount: number;
    let spiceLevel: SpicePreference;
    let doiLevel: DoiPreference;
    let chutneyLevel: ChutneyPreference;
    let includeOnion: boolean;
    let includeCilantro: boolean;
    let includeSev = false;
    let includeCucumber = false;
    let includeBhajaMasala = false;
    let includeBlackSalt = false;

    if (canBeDoiUsual) {
      pieceCount = prefs.preferredPieceCount;
      spiceLevel = prefs.preferredSpice;
      doiLevel = prefs.preferredDoi ?? 'regular';
      chutneyLevel = prefs.preferredChutney ?? 'regular';
      includeOnion = prefs.prefersOnion;
      includeCilantro = prefs.prefersCilantro;
      if (hasSev && prefs.likesSev && rng() < 0.72) includeSev = true;
      if (
        hasCucumber &&
        prefs.likesCucumber &&
        rng() < (includeSev ? 0.35 : 0.72)
      ) {
        includeCucumber = true;
      }
      if (hasBhaja && prefs.likesBhajaMasala && rng() < 0.45) {
        includeBhajaMasala = true;
      }
      if (
        hasSalt &&
        !includeBhajaMasala &&
        prefs.likesBlackSalt &&
        rng() < 0.4
      ) {
        includeBlackSalt = true;
      }
    } else {
      const allowedDoiPieces: readonly number[] =
        targetClass === 'simple' ? [4, 6] : [4, 5, 6];
      pieceCount = pickFrom(allowedDoiPieces, rng);
      spiceLevel =
        personality.spiceBias === 'spicy_preferred'
          ? rng() < 0.72
            ? 'spicy'
            : 'medium'
          : personality.spiceBias === 'mild_or_medium'
            ? rng() < 0.62
              ? 'mild'
              : 'medium'
            : targetClass === 'simple'
              ? pickFrom(['mild', 'medium'] as const, rng)
              : pickFrom(['mild', 'medium', 'spicy'] as const, rng);

      doiLevel =
        targetClass === 'simple'
          ? 'regular'
          : prefs.preferredDoi === 'extra'
            ? rng() < 0.68
              ? 'extra'
              : 'regular'
            : rng() < 0.36
              ? 'extra'
              : 'regular';
      chutneyLevel =
        targetClass === 'simple'
          ? 'regular'
          : prefs.preferredChutney === 'extra'
            ? rng() < 0.66
              ? 'extra'
              : 'regular'
            : rng() < 0.36
              ? 'extra'
              : 'regular';

      includeOnion = prefs.prefersOnion;
      includeCilantro = prefs.prefersCilantro;
      if (targetClass === 'simple') {
        includeOnion = true;
        includeCilantro = true;
      } else if (targetClass === 'complex' && rng() < 0.42) {
        if (rng() < 0.5) includeOnion = false;
        else includeCilantro = false;
      } else if (targetClass === 'customised' && rng() < 0.24) {
        if (rng() < 0.5) includeOnion = false;
        else includeCilantro = false;
      }

      // Specialty & complex Doi Fuchka toppings (now allows Sev + Cucumber together!)
      const wantsDoiTopping = targetClass !== 'simple';
      if (wantsDoiTopping) {
        const sevChance =
          targetClass === 'specialty'
            ? prefs.likesSev
              ? 0.75
              : 0.45
            : prefs.likesSev
              ? 0.52
              : 0.25;
        const cucChance =
          targetClass === 'specialty'
            ? prefs.likesCucumber
              ? 0.75
              : 0.45
            : prefs.likesCucumber
              ? 0.52
              : 0.25;

        if (hasSev && rng() < sevChance) {
          includeSev = true;
        }
        // Allow Sev + Cucumber together on complex/specialty orders for rich variety
        const pairedCucumberChance = includeSev
          ? targetClass === 'complex' || targetClass === 'specialty'
            ? prefs.likesCucumber
              ? 0.45
              : 0.22
            : 0.12
          : cucChance;
        if (hasCucumber && rng() < pairedCucumberChance) {
          includeCucumber = true;
        }

        // If targetClass was 'specialty' and Doi toppings are unlocked, ensure at least one appears
        if (
          targetClass === 'specialty' &&
          !includeSev &&
          !includeCucumber &&
          (hasSev || hasCucumber)
        ) {
          if (hasSev && hasCucumber) {
            if (prefs.likesCucumber && !prefs.likesSev) includeCucumber = true;
            else if (prefs.likesSev && !prefs.likesCucumber) includeSev = true;
            else if (rng() < 0.5) includeSev = true;
            else includeCucumber = true;
          } else if (hasSev) {
            includeSev = true;
          } else if (hasCucumber) {
            includeCucumber = true;
          }
        }
      }

      if (targetClass !== 'simple') {
        if (hasBhaja && rng() < (prefs.likesBhajaMasala ? 0.45 : 0.22)) {
          includeBhajaMasala = true;
        }
        if (
          hasSalt &&
          !includeBhajaMasala &&
          rng() < (prefs.likesBlackSalt ? 0.4 : 0.18)
        ) {
          includeBlackSalt = true;
        }
      }
    }

    const baseDoiSpec: FuchkaOrderSpec = {
      dish: 'doi_fuchka',
      pieceCount,
      spiceLevel,
      tokLevel: 'regular',
      doiLevel,
      chutneyLevel,
      includeOnion,
      includeCilantro,
      ...(includeSev ? { includeSev: true } : {}),
      ...(includeCucumber ? { includeCucumber: true } : {}),
      ...(includeBhajaMasala ? { includeBhajaMasala: true } : {}),
      ...(includeBlackSalt ? { includeBlackSalt: true } : {}),
    };

    const resolvedDoiRecipe = resolveRecipeForOrderSpec(baseDoiSpec);
    const doiSpec: FuchkaOrderSpec = {
      ...baseDoiSpec,
      recipeId: resolvedDoiRecipe.id,
    };

    return {
      spec: doiSpec,
      complexity: classifyOrderComplexity(doiSpec),
      orderCategory: classifyOrderCategory(doiSpec),
      isUsualOrder: canBeDoiUsual,
    };
  }

  // Classic Fuchka path
  const curiosity = traits?.curiosityLevel ?? 0.5;
  const effectiveFavoriteChance = Math.max(
    0.25,
    Math.min(0.78, personality.favoriteOrderChance * (1.12 - curiosity * 0.28)),
  );
  const orderFavorite =
    visitCount >= 1
      ? rng() < effectiveFavoriteChance
      : safeDay === 1 && rng() < 0.55;

  let pieceCount: number;
  let spiceLevel: SpicePreference;
  let tokLevel: TokPreference;
  let includeOnion: boolean;
  let includeCilantro: boolean;
  let includeBhajaMasala = false;
  let includeBlackSalt = false;
  let includeEgg = false;
  let includeMustardOil = false;
  let includeNagaChili = false;
  let includeLime = false;
  let includeMint = false;
  let includeKhejurGur = false;
  let isUsualOrder = false;

  if (orderFavorite) {
    isUsualOrder = visitCount >= 1;
    pieceCount = prefs.preferredPieceCount;
    spiceLevel = prefs.preferredSpice;
    tokLevel = prefs.preferredTok;
    includeOnion = prefs.prefersOnion;
    includeCilantro = prefs.prefersCilantro;

    // On Day 1 keep first-time visits gentle unless customer naturally excludes one garnish
    if (safeDay === 1 && !includeOnion && !includeCilantro) {
      includeCilantro = true;
    }

    if (
      targetClass !== 'simple' &&
      hasBhaja &&
      (prefs.likesBhajaMasala ? rng() < 0.62 : rng() < 0.18)
    ) {
      includeBhajaMasala = true;
    }
    if (
      targetClass !== 'simple' &&
      hasSalt &&
      (prefs.likesBlackSalt ? rng() < 0.58 : rng() < 0.16)
    ) {
      includeBlackSalt = true;
    }
  } else {
    const allowedPieces: readonly number[] =
      safeDay === 1 || targetClass === 'simple' ? [4, 6] : [3, 4, 5, 6];
    pieceCount = pickFrom(allowedPieces, rng);

    if (personality.spiceBias === 'spicy_preferred') {
      spiceLevel = rng() < 0.74 ? 'spicy' : 'medium';
    } else if (personality.spiceBias === 'mild_or_medium') {
      spiceLevel = rng() < 0.58 ? 'mild' : 'medium';
    } else {
      const spicePool: readonly SpicePreference[] =
        targetClass === 'simple'
          ? ['mild', 'medium', 'medium']
          : ['mild', 'medium', 'spicy'];
      spiceLevel = pickFrom(spicePool, rng);
    }

    const extraTokChance =
      targetClass === 'simple'
        ? 0.18
        : targetClass === 'customised'
          ? prefs.preferredTok === 'extra'
            ? 0.62
            : 0.42
          : prefs.preferredTok === 'extra'
            ? 0.7
            : 0.5;
    tokLevel = rng() < extraTokChance ? 'extra' : 'regular';

    includeOnion = true;
    includeCilantro = true;
    if (targetClass === 'customised') {
      if (rng() < personality.customizationTendency * 0.62) {
        if (rng() < 0.5) includeOnion = false;
        else includeCilantro = false;
      }
    } else if (targetClass === 'complex' || targetClass === 'specialty') {
      const exclRoll = rng();
      const exclThreshold =
        targetClass === 'complex'
          ? 0.78
          : personality.customizationTendency * 0.55;
      if (exclRoll < exclThreshold * 0.45) {
        includeOnion = false;
      } else if (exclRoll < exclThreshold * 0.85) {
        includeCilantro = false;
      } else if (targetClass === 'complex' && exclRoll < exclThreshold) {
        includeOnion = false;
        includeCilantro = false;
      }
    }

    const seasoningChance =
      targetClass === 'simple'
        ? 0.0
        : targetClass === 'complex'
          ? 0.62
          : targetClass === 'specialty'
            ? 0.42
            : 0.34;
    if (hasBhaja && rng() < seasoningChance) {
      includeBhajaMasala = true;
    }
    if (hasSalt && rng() < seasoningChance * 0.85) {
      includeBlackSalt = true;
    }
  }

  // Unlocked specialty shell toppings (at most 1 hallmark topping per plate for culinary clarity)
  const toppingCandidates: { id: 'egg' | 'mustard' | 'naga'; weight: number }[] = [];
  if (hasEgg) {
    toppingCandidates.push({ id: 'egg', weight: prefs.likesBoiledEgg ? 3.2 : 1.0 });
  }
  if (hasMustard) {
    toppingCandidates.push({
      id: 'mustard',
      weight: prefs.likesMustardOil ? 3.2 : 0.9,
    });
  }
  if (hasNaga && spiceLevel !== 'mild') {
    toppingCandidates.push({
      id: 'naga',
      weight:
        prefs.likesNagaChili || personality.spiceBias === 'spicy_preferred'
          ? 3.6
          : 0.65,
    });
  }

  // Unlocked tok infusions (strictly at most 1 infusion per katori so flavours never clash)
  const tokCandidates: { id: 'lime' | 'mint' | 'gur'; weight: number }[] = [];
  if (hasLime) {
    tokCandidates.push({ id: 'lime', weight: prefs.likesLime ? 3.2 : 1.0 });
  }
  if (hasMint) {
    tokCandidates.push({ id: 'mint', weight: prefs.likesFreshMint ? 3.2 : 1.0 });
  }
  if (hasGur) {
    tokCandidates.push({ id: 'gur', weight: prefs.likesKhejurGur ? 3.2 : 0.9 });
  }

  const pickWeighted = <T extends { weight: number }>(items: readonly T[]): T => {
    const totalWeight = items.reduce((s, c) => s + c.weight, 0);
    let pick = rng() * totalWeight;
    for (const candidate of items) {
      pick -= candidate.weight;
      if (pick <= 0) return candidate;
    }
    return items[0]!;
  };

  if (targetClass !== 'simple' && toppingCandidates.length > 0) {
    const specialtyToppingChance =
      targetClass === 'specialty'
        ? 0.78
        : targetClass === 'complex'
          ? 0.45
          : 0.24;
    if (rng() < specialtyToppingChance) {
      const chosen = pickWeighted(toppingCandidates);
      if (chosen.id === 'egg') includeEgg = true;
      else if (chosen.id === 'mustard') includeMustardOil = true;
      else if (chosen.id === 'naga') includeNagaChili = true;
    }
  }

  if (targetClass !== 'simple' && tokCandidates.length > 0) {
    const tokInfusionChance =
      targetClass === 'specialty'
        ? includeEgg || includeMustardOil || includeNagaChili
          ? 0.34
          : 0.82
        : targetClass === 'complex'
          ? 0.42
          : 0.22;
    if (rng() < tokInfusionChance) {
      const chosen = pickWeighted(tokCandidates);
      if (chosen.id === 'lime') includeLime = true;
      else if (chosen.id === 'mint') includeMint = true;
      else if (chosen.id === 'gur') includeKhejurGur = true;
    }
  }

  // Keep total optional add-ons readable (max 3 extras per order)
  let extraCount =
    (includeBhajaMasala ? 1 : 0) +
    (includeBlackSalt ? 1 : 0) +
    (includeEgg ? 1 : 0) +
    (includeMustardOil ? 1 : 0) +
    (includeNagaChili ? 1 : 0) +
    (includeLime ? 1 : 0) +
    (includeMint ? 1 : 0) +
    (includeKhejurGur ? 1 : 0);
  if (extraCount > 3 && includeBlackSalt) {
    includeBlackSalt = false;
    extraCount -= 1;
  }
  if (extraCount > 3 && includeBhajaMasala) {
    includeBhajaMasala = false;
  }

  const baseSpec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount,
    spiceLevel,
    tokLevel,
    includeOnion,
    includeCilantro,
    ...(includeBhajaMasala ? { includeBhajaMasala: true } : {}),
    ...(includeBlackSalt ? { includeBlackSalt: true } : {}),
    ...(includeEgg ? { includeEgg: true } : {}),
    ...(includeMustardOil ? { includeMustardOil: true } : {}),
    ...(includeNagaChili ? { includeNagaChili: true } : {}),
    ...(includeLime ? { includeLime: true } : {}),
    ...(includeMint ? { includeMint: true } : {}),
    ...(includeKhejurGur ? { includeKhejurGur: true } : {}),
  };

  const resolvedRecipe = resolveRecipeForOrderSpec(baseSpec);
  const spec: FuchkaOrderSpec =
    resolvedRecipe.id !== 'classic_fuchka'
      ? { ...baseSpec, recipeId: resolvedRecipe.id }
      : baseSpec;

  return {
    spec,
    complexity: classifyOrderComplexity(spec),
    orderCategory: classifyOrderCategory(spec),
    isUsualOrder,
  };
}

function describeSpiceNatural(spice: SpicePreference, rng: () => number): string {
  if (spice === 'mild') {
    return pickFrom(['mild (no chili)', 'no green chili', 'gentle mild'], rng);
  }
  if (spice === 'spicy') {
    return pickFrom(['extra spicy', 'properly spicy (double chili)', 'spicy'], rng);
  }
  return pickFrom(['medium spice', 'regular medium chili', 'classic medium heat'], rng);
}

function describeTokNatural(tok: TokPreference, rng: () => number): string {
  if (tok === 'extra') {
    return pickFrom(
      ['extra tangy tamarind tok', 'extra tok', 'double tamarind tok'],
      rng,
    );
  }
  return pickFrom(
    ['regular tamarind tok', 'standard tok', 'regular tok'],
    rng,
  );
}

function describeGarnishNatural(spec: FuchkaOrderSpec): string {
  if (spec.includeOnion && spec.includeCilantro) {
    return 'with onions and cilantro';
  }
  if (!spec.includeOnion && spec.includeCilantro) {
    return 'with cilantro and NO onions';
  }
  if (spec.includeOnion && !spec.includeCilantro) {
    return 'with red onions and NO cilantro';
  }
  return 'plain—NO onions and NO cilantro';
}

function describeSeasoningsNatural(spec: FuchkaOrderSpec): string {
  const parts: string[] = [];
  if (spec.includeSev) parts.push('crispy golden Crunchy Sev');
  if (spec.includeCucumber) parts.push('cool diced cucumber');
  if (spec.includeEgg) parts.push('grated boiled egg');
  if (spec.includeMustardOil) parts.push('raw mustard oil');
  if (spec.includeNagaChili) parts.push('Sylheti Naga chili');
  if (spec.includeBhajaMasala) parts.push('roasted Bhaja Masala');
  if (spec.includeBlackSalt) parts.push('a pinch of Bit Lobon');
  if (spec.includeLime) parts.push('fresh lebu lime in the tok');
  if (spec.includeMint) parts.push('fresh pudina mint in the tok');
  if (spec.includeKhejurGur) parts.push('sweet khejur gur in the tok');
  if (parts.length === 0) return '';
  if (parts.length === 1) return ` plus ${parts[0]}`;
  return ` plus ${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * Formats an authoritative, concise summary string that strictly matches `spec`.
 */
export function formatOrderSummary(
  spec: FuchkaOrderSpec,
  isUsualOrder = false,
): string {
  const recipe = resolveRecipeForOrderSpec(spec);
  const spiceTitle =
    spec.spiceLevel === 'spicy'
      ? 'Spicy'
      : spec.spiceLevel === 'mild'
        ? 'Mild'
        : 'Medium';

  if (spec.dish === 'doi_fuchka') {
    const doiTitle = spec.doiLevel === 'extra' ? 'Extra Doi' : 'Sweet Doi';
    const chutneyTitle =
      spec.chutneyLevel === 'extra' ? 'Extra Chutney' : 'Tamarind Chutney';
    const title =
      recipe.id !== 'classic_doi_fuchka'
        ? recipe.name
        : isUsualOrder
          ? 'The Usual Doi'
          : recipe.name;
    const parts: string[] = [title, `${spec.pieceCount}pc Platter`, spiceTitle];
    if (!spec.includeOnion) parts.push('No Onions');
    if (!spec.includeCilantro) parts.push('No Cilantro');
    parts.push(doiTitle, chutneyTitle);

    const extras: string[] = [];
    if (spec.includeSev) extras.push('Crunchy Sev');
    if (spec.includeCucumber) extras.push('Crisp Cucumber');
    if (spec.includeBhajaMasala) extras.push('Bhaja Masala');
    if (spec.includeBlackSalt) extras.push('Bit Lobon');

    const base = parts.join(' · ');
    return extras.length > 0 ? `${base} + ${extras.join(' & ')}` : base;
  }

  const tokTitle = spec.tokLevel === 'extra' ? 'Extra Tok' : 'Regular Tok';
  const title =
    recipe.id !== 'classic_fuchka'
      ? recipe.name
      : isUsualOrder
        ? 'The Usual'
        : 'Classic Fuchka';
  const parts: string[] = [title, `${spec.pieceCount} Pieces`, spiceTitle];
  if (!spec.includeOnion) parts.push('No Onions');
  if (!spec.includeCilantro) parts.push('No Cilantro');
  parts.push(tokTitle);

  const extras: string[] = [];
  if (spec.includeEgg) extras.push('Grated Egg');
  if (spec.includeMustardOil) extras.push('Mustard Oil');
  if (spec.includeNagaChili) extras.push('Naga Chili');
  if (spec.includeBhajaMasala) extras.push('Bhaja Masala');
  if (spec.includeBlackSalt) extras.push('Bit Lobon');
  if (spec.includeLime) extras.push('Lebu Lime');
  if (spec.includeMint) extras.push('Pudina Mint');
  if (spec.includeKhejurGur) extras.push('Khejur Gur');

  const base = parts.join(' · ');
  return extras.length > 0 ? `${base} + ${extras.join(' & ')}` : base;
}

/**
 * Generates crystal-clear clarification dialogue ("What?") that explicitly spells out
 * every single required dimension of `spec` so the player is never confused.
 */
export function buildClarificationDialogue(spec: FuchkaOrderSpec): string {
  const pieceWord = PIECE_WORDS[spec.pieceCount] ?? String(spec.pieceCount);
  const capPiece = pieceWord.charAt(0).toUpperCase() + pieceWord.slice(1);
  const onionPart = spec.includeOnion ? 'red onions' : 'NO onions';
  const cilantroPart = spec.includeCilantro ? 'fresh cilantro' : 'NO cilantro';
  const spicePart =
    spec.spiceLevel === 'mild'
      ? 'mild (0× chili)'
      : spec.spiceLevel === 'spicy'
        ? 'spicy (2× green chili)'
        : 'medium (1× green chili)';

  if (spec.dish === 'doi_fuchka') {
    const doiPart =
      spec.doiLevel === 'extra'
        ? 'extra (2×) chilled Sweet Doi'
        : 'regular (1×) chilled Sweet Doi';
    const chutneyPart =
      spec.chutneyLevel === 'extra'
        ? 'extra (2×) Tamarind Chutney'
        : 'regular (1×) Tamarind Chutney';
    const extras: string[] = [];
    if (spec.includeSev) extras.push('Crunchy Sev');
    if (spec.includeCucumber) extras.push('crisp diced cucumber');
    if (spec.includeBhajaMasala) extras.push('roasted Bhaja Masala');
    if (spec.includeBlackSalt) extras.push('a pinch of Bit Lobon');
    const extraClause =
      extras.length > 0
        ? ` Topped with ${extras.length === 1 ? extras[0] : `${extras.slice(0, -1).join(', ')} and ${extras[extras.length - 1]}`}!`
        : '';

    return `A Doi Fuchka platter: ${pieceWord} filled shells coated in ${doiPart}, drizzled with ${chutneyPart}, ${onionPart}, ${cilantroPart}, and ${spicePart}.${extraClause}`;
  }

  const tokPart =
    spec.tokLevel === 'extra'
      ? 'extra (2×) tamarind tok'
      : 'regular (1×) tamarind tok';

  const extras: string[] = [];
  if (spec.includeEgg) extras.push('grated boiled egg on every shell');
  if (spec.includeMustardOil) extras.push('raw mustard oil drizzle');
  if (spec.includeNagaChili) extras.push('Sylheti Naga chili');
  if (spec.includeBhajaMasala) extras.push('roasted Bhaja Masala');
  if (spec.includeBlackSalt) extras.push('a pinch of Bit Lobon');
  if (spec.includeLime) extras.push('fresh lebu lime squeezed into the tok');
  if (spec.includeMint) extras.push('fresh pudina mint steeped in the tok');
  if (spec.includeKhejurGur) extras.push('sweet khejur gur swirled into the tok');
  const extraClause =
    extras.length > 0
      ? ` Don't forget ${extras.length === 1 ? extras[0] : `${extras.slice(0, -1).join(', ')} and ${extras[extras.length - 1]}`}!`
      : '';

  return `${capPiece} crispy shells with Aloo & Chola, ${onionPart}, ${cilantroPart}, ${spicePart}, and ${tokPart}.${extraClause}`;
}

function buildRequestDialogueInternal(params: {
  readonly spec: FuchkaOrderSpec;
  readonly character: CustomerDefinition;
  readonly personality: CustomerPersonalityProfile;
  readonly isReturning: boolean;
  readonly isUsualOrder: boolean;
  readonly visitRecord?: CustomerVisitRecord;
  readonly recentTemplateKeys?: readonly string[];
  readonly rng: () => number;
}): { readonly dialogue: string; readonly templateKey: string } {
  const {
    spec,
    character,
    personality,
    isReturning,
    isUsualOrder,
    visitRecord,
    recentTemplateKeys,
    rng,
  } = params;
  const pieceWord = PIECE_WORDS[spec.pieceCount] ?? String(spec.pieceCount);
  const spiceDesc = describeSpiceNatural(spec.spiceLevel, rng);
  const tokDesc = describeTokNatural(spec.tokLevel, rng);
  const garnishDesc = describeGarnishNatural(spec);
  const seasoningDesc = describeSeasoningsNatural(spec);
  const recipe = resolveRecipeForOrderSpec(spec);

  const coreOrder =
    spec.dish === 'doi_fuchka'
      ? `a ${pieceWord}-piece ${recipe.name} platter with ${spec.doiLevel === 'extra' ? 'extra chilled Sweet Doi' : 'chilled Sweet Doi'}, ${spec.chutneyLevel === 'extra' ? 'extra Tamarind Chutney' : 'Tamarind Chutney'}, ${spiceDesc}, ${garnishDesc}${seasoningDesc}`
      : `${pieceWord} ${recipe.id !== 'classic_fuchka' ? recipe.name : 'fuchka'}, ${spiceDesc}, ${garnishDesc}, and ${tokDesc}${seasoningDesc}`;

  const voice = character.voiceLines;
  const hasGenuineVisit = isReturning && (visitRecord?.visitCount ?? 1) >= 1;
  const lastTier = hasGenuineVisit ? visitRecord?.lastTier ?? null : null;
  const lastDish = hasGenuineVisit ? visitRecord?.lastDish : undefined;
  const switchedDish = Boolean(lastDish && lastDish !== spec.dish);
  const isSpecialtyOrder = classifyOrderCategory(spec) === 'specialty';

  const recentSet = new Set(recentTemplateKeys ?? []);

  const pickNonRepeating = (
    pool: readonly string[],
    prefixKey: string,
  ): { readonly text: string; readonly key: string } => {
    const indexed = pool.map((text, idx) => ({
      text,
      key: `${character.id}:${prefixKey}:${idx}`,
    }));
    const fresh = indexed.filter((item) => !recentSet.has(item.key));
    const chosen = pickFrom(fresh.length > 0 ? fresh : indexed, rng);
    return chosen;
  };

  // Character-specific natural voice hooks layered cleanly with honest history
  if (voice) {
    if (!hasGenuineVisit) {
      if (spec.dish === 'doi_fuchka' && voice.doiExcitedOpeners?.length) {
        const opener = pickNonRepeating(voice.doiExcitedOpeners, 'first_doi');
        return {
          dialogue: `${opener.text} Could I get ${coreOrder}?`,
          templateKey: opener.key,
        };
      }
      const opener = pickNonRepeating(voice.firstVisitOpeners, 'first');
      const ending =
        character.behaviorTraits?.dialogueExpressiveness === 'terse'
          ? `${opener.text} ${coreOrder}.`
          : `${opener.text} Could I get ${coreOrder}?`;
      return { dialogue: ending, templateKey: opener.key };
    }

    // Returning guest after a previous order slipped — honest, never fabricates praise
    if (lastTier === 'needs_work' && voice.returningAfterMistakeOpeners.length > 0) {
      const opener = pickNonRepeating(
        voice.returningAfterMistakeOpeners,
        'return_retry',
      );
      return {
        dialogue: `${opener.text} ${coreOrder}, please.`,
        templateKey: opener.key,
      };
    }

    // Returning guest explicitly switching between Classic & Doi Fuchka (strictly truthful!)
    if (switchedDish && !isUsualOrder) {
      const dishBridge =
        spec.dish === 'doi_fuchka'
          ? lastTier === 'perfect'
            ? 'Loved the Classic last time—switching to chilled Doi today:'
            : 'Trying Doi Fuchka instead of Classic today:'
          : lastTier === 'perfect'
            ? 'Loved the Doi Fuchka last time—back to Classic today:'
            : 'Switching from Doi Fuchka to Classic today:';
      return {
        dialogue: `${dishBridge} ${coreOrder}, please.`,
        templateKey: `${character.id}:dish_switch:${spec.dish}`,
      };
    }

    // Returning guest ordering their signature usual (supports both Classic and Doi usuals!)
    if (isUsualOrder && voice.returningUsualOpeners.length > 0) {
      const opener = pickNonRepeating(voice.returningUsualOpeners, 'usual');
      return {
        dialogue: `${opener.text} ${coreOrder}, please.`,
        templateKey: opener.key,
      };
    }

    // Returning guest excited for Doi Fuchka or trying a specialty/new recipe
    if (
      spec.dish === 'doi_fuchka' &&
      voice.doiExcitedOpeners?.length &&
      rng() < 0.55
    ) {
      const opener = pickNonRepeating(voice.doiExcitedOpeners, 'return_doi');
      return {
        dialogue: `${opener.text} ${coreOrder}, please!`,
        templateKey: opener.key,
      };
    }

    if (
      (isSpecialtyOrder ||
        (visitRecord?.lastRecipeId && visitRecord.lastRecipeId !== recipe.id)) &&
      voice.tryingNewOpeners.length > 0
    ) {
      const opener = pickNonRepeating(voice.tryingNewOpeners, 'trying_new');
      return {
        dialogue: `${opener.text} ${coreOrder}, please.`,
        templateKey: opener.key,
      };
    }

    if (voice.returningHappyOpeners.length > 0) {
      const opener = pickNonRepeating(voice.returningHappyOpeners, 'return_happy');
      const tail =
        character.behaviorTraits?.dialogueExpressiveness === 'terse'
          ? `${opener.text} ${coreOrder}.`
          : `${opener.text} Could I have ${coreOrder}?`;
      return { dialogue: tail, templateKey: opener.key };
    }
  }

  // Fallback personality-driven templates if a custom character omits voiceLines
  if (hasGenuineVisit && isUsualOrder) {
    const key = `${character.id}:fallback_usual:${personality.dialogueStyle}`;
    switch (personality.dialogueStyle) {
      case 'familiar':
        return {
          dialogue: `Good to be back! My usual: ${coreOrder}, please!`,
          templateKey: key,
        };
      case 'direct':
        return {
          dialogue: `Tight schedule again—my usual: ${coreOrder}. Quick as you can!`,
          templateKey: key,
        };
      case 'bold_spice':
        return {
          dialogue: `Back for the heat! Give me ${coreOrder}, please!`,
          templateKey: key,
        };
      case 'discerning':
        return {
          dialogue: `You earned a return visit. Same exact plate: ${coreOrder}.`,
          templateKey: key,
        };
      case 'curious':
        return {
          dialogue: `Okay, I'm officially hooked now! Can I get ${coreOrder} again?`,
          templateKey: key,
        };
      case 'warm':
      default:
        return {
          dialogue: `Hello again, friend! Just my favorite today: ${coreOrder}, please.`,
          templateKey: key,
        };
    }
  }

  return {
    dialogue: `Good to see you! Could I please have ${coreOrder}?`,
    templateKey: `${character.id}:fallback_default`,
  };
}

/**
 * Generates natural-language order dialogue tailored to the customer's individual voice,
 * personality, and truthful returning history while guaranteeing 100% agreement with `spec`.
 */
export function buildRequestDialogue(params: {
  readonly spec: FuchkaOrderSpec;
  readonly character: CustomerDefinition;
  readonly personality: CustomerPersonalityProfile;
  readonly isReturning: boolean;
  readonly isUsualOrder: boolean;
  readonly visitRecord?: CustomerVisitRecord;
  readonly recentTemplateKeys?: readonly string[];
  readonly rng: () => number;
}): string {
  return buildRequestDialogueInternal(params).dialogue;
}

/**
 * Generates a complete, consistent CustomerOrder for a customer definition.
 * Preserves Clara's welcoming Day 1 first-order classic spec while delivering
 * rich, day-progressive variety across all customers and shifts.
 */
export function generateCustomerOrder(
  character: CustomerDefinition,
  options: GenerateOrderOptions,
): CustomerOrder {
  const rng =
    options.random ??
    defaultSeededRandom(
      options.dayNumber * 313 + options.orderId * 277 + character.id.length * 53,
    );

  const visitCount = options.visitRecord?.visitCount ?? 0;
  const isReturning = visitCount >= 1;
  const personality = getPersonalityProfile(character.personalityId);

  // Preserve Day 1 Order #1 classic welcome for Clara so onboarding is consistent
  let spec: FuchkaOrderSpec;
  let complexity: OrderComplexity;
  let orderCategory: OrderComplexityClass;
  let isUsualOrder = false;

  if (
    options.dayNumber === 1 &&
    options.orderId === 1 &&
    character.id === 'clara' &&
    visitCount === 0
  ) {
    const baseVariant = character.orderVariants[0]!;
    spec = { ...baseVariant.spec };
    complexity = classifyOrderComplexity(spec);
    orderCategory = classifyOrderCategory(spec);
  } else {
    const generated = generateOrderSpecForCustomer(character, {
      dayNumber: options.dayNumber,
      visitCount,
      visitRecord: options.visitRecord,
      recentOrderHistory: options.recentOrderHistory,
      unlockedIngredients: options.unlockedIngredients,
      random: rng,
    });
    spec = generated.spec;
    complexity = generated.complexity;
    orderCategory = generated.orderCategory;
    isUsualOrder = generated.isUsualOrder;
  }

  // Defensive validation safeguard so no impossible order ever reaches the counter
  const validation = validateOrderSpec(spec, options.unlockedIngredients);
  if (!validation.valid) {
    spec = {
      dish: 'classic_fuchka',
      pieceCount: 4,
      spiceLevel: 'medium',
      tokLevel: 'regular',
      includeOnion: true,
      includeCilantro: true,
    };
    complexity = classifyOrderComplexity(spec);
    orderCategory = classifyOrderCategory(spec);
    isUsualOrder = false;
  }

  const recentTemplateKeys = (options.recentOrderHistory ?? [])
    .map((entry) => entry.templateKey)
    .filter((key): key is string => Boolean(key));

  const builtDialogue = buildRequestDialogueInternal({
    spec,
    character,
    personality,
    isReturning,
    isUsualOrder,
    visitRecord: options.visitRecord,
    recentTemplateKeys,
    rng,
  });

  const clarificationDialogue = buildClarificationDialogue(spec);
  const summary = formatOrderSummary(spec, isUsualOrder);

  return {
    id: Math.max(1, Math.floor(options.orderId)),
    customerId: character.id,
    customerName: character.name,
    customerTag: character.titleTag,
    personalityId: character.personalityId,
    complexity,
    orderCategory,
    templateKey: builtDialogue.templateKey,
    isUsualOrder,
    isReturningCustomer: isReturning,
    summary,
    requestDialogue: builtDialogue.dialogue,
    clarificationDialogue,
    waitingDialogue: pickFrom(character.waitingLines, rng),
    readyDialogue: pickFrom(character.readyLines, rng),
    spec,
  };
}
