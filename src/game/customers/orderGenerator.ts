import type { FuchkaOrderSpec, SpicePreference, TokPreference } from '../prep/recipes';
import type { PlayableIngredientId } from '../shop/shopTypes';
import type { CustomerOrder } from '../types';
import {
  getPersonalityProfile,
  type CustomerPersonalityProfile,
  type OrderComplexity,
} from './customerPersonalities';
import type { CustomerDefinition, CustomerVisitRecord } from './customerTypes';

export interface GenerateOrderOptions {
  readonly orderId: number;
  readonly dayNumber: number;
  readonly visitRecord?: CustomerVisitRecord;
  readonly unlockedIngredients?: readonly PlayableIngredientId[];
  readonly random?: () => number;
}

export interface GeneratedOrderSpecResult {
  readonly spec: FuchkaOrderSpec;
  readonly complexity: OrderComplexity;
  readonly isUsualOrder: boolean;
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
 * Computes the intrinsic complexity of a FuchkaOrderSpec based on how many
 * non-standard customizations or exclusions the player must track.
 */
export function classifyOrderComplexity(spec: FuchkaOrderSpec): OrderComplexity {
  let points = 0;
  if (spec.pieceCount === 3 || spec.pieceCount === 5) points += 1;
  if (!spec.includeOnion) points += 1;
  if (!spec.includeCilantro) points += 1;
  if (spec.spiceLevel === 'spicy' || spec.spiceLevel === 'mild') points += 1;
  if (spec.tokLevel === 'extra') points += 1;
  if (spec.includeBhajaMasala) points += 1;
  if (spec.includeBlackSalt) points += 1;

  if (points <= 1) return 'simple';
  if (points <= 3) return 'moderate';
  return 'particular';
}

/**
 * Selects target order complexity using day progression + customer personality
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

  // Day 4+: Full range, keeping ~30-45% simple/moderate orders for healthy rhythm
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
 * Generates an authoritative FuchkaOrderSpec strictly constrained to currently
 * supported mechanics and unlocked seasonings.
 */
export function generateOrderSpecForCustomer(
  character: CustomerDefinition,
  options: {
    readonly dayNumber: number;
    readonly visitCount: number;
    readonly unlockedIngredients?: readonly PlayableIngredientId[];
    readonly random: () => number;
  },
): GeneratedOrderSpecResult {
  const { dayNumber, visitCount, random: rng } = options;
  const personality = getPersonalityProfile(character.personalityId);
  const prefs = character.preferences;
  const unlocked = options.unlockedIngredients ?? [];
  const hasBhaja = unlocked.includes('bhaja_masala');
  const hasSalt = unlocked.includes('black_salt');

  const safeDay = Math.max(1, Math.floor(dayNumber));
  const targetComplexity = selectTargetComplexity(safeDay, personality, rng);

  // Returning customers often order their stable favorite ("the usual"),
  // while still staying capable of ordering something different occasionally.
  const orderFavorite =
    visitCount >= 1
      ? rng() < personality.favoriteOrderChance
      : safeDay === 1 && rng() < 0.55;

  let pieceCount: number;
  let spiceLevel: SpicePreference;
  let tokLevel: TokPreference;
  let includeOnion: boolean;
  let includeCilantro: boolean;
  let includeBhajaMasala = false;
  let includeBlackSalt = false;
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

    if (hasBhaja && (prefs.likesBhajaMasala ? rng() < 0.72 : rng() < 0.25)) {
      includeBhajaMasala = true;
    }
    if (hasSalt && (prefs.likesBlackSalt ? rng() < 0.7 : rng() < 0.22)) {
      includeBlackSalt = true;
    }
  } else {
    // Varied order generation shaped by day progression & personality
    const allowedPieces: readonly number[] =
      safeDay === 1
        ? [4, 6]
        : targetComplexity === 'simple'
          ? [4, 6]
          : [3, 4, 5, 6];
    pieceCount = pickFrom(allowedPieces, rng);

    if (personality.spiceBias === 'spicy_preferred') {
      spiceLevel = rng() < 0.75 ? 'spicy' : 'medium';
    } else if (personality.spiceBias === 'mild_or_medium') {
      spiceLevel = rng() < 0.55 ? 'mild' : 'medium';
    } else {
      const spicePool: readonly SpicePreference[] =
        targetComplexity === 'simple'
          ? ['mild', 'medium', 'medium']
          : ['mild', 'medium', 'spicy'];
      spiceLevel = pickFrom(spicePool, rng);
    }

    const extraTokChance =
      targetComplexity === 'simple'
        ? 0.25
        : prefs.preferredTok === 'extra'
          ? 0.65
          : 0.45;
    tokLevel = rng() < extraTokChance ? 'extra' : 'regular';

    // Garnish inclusions / exclusions
    includeOnion = true;
    includeCilantro = true;
    if (targetComplexity === 'moderate') {
      if (rng() < personality.customizationTendency * 0.65) {
        if (rng() < 0.5) {
          includeOnion = false;
        } else {
          includeCilantro = false;
        }
      }
    } else if (targetComplexity === 'particular') {
      const exclRoll = rng();
      if (exclRoll < 0.36) {
        includeOnion = false;
      } else if (exclRoll < 0.72) {
        includeCilantro = false;
      } else if (exclRoll < 0.88) {
        includeOnion = false;
        includeCilantro = false;
      }
    }

    // Unlocked seasonings ONLY — never requested when locked
    const seasoningChance =
      targetComplexity === 'particular'
        ? 0.65
        : targetComplexity === 'moderate'
          ? 0.48
          : 0.3;
    if (hasBhaja && rng() < seasoningChance) {
      includeBhajaMasala = true;
    }
    if (hasSalt && rng() < seasoningChance * 0.9) {
      includeBlackSalt = true;
    }
  }

  const spec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount,
    spiceLevel,
    tokLevel,
    includeOnion,
    includeCilantro,
    ...(includeBhajaMasala ? { includeBhajaMasala: true } : {}),
    ...(includeBlackSalt ? { includeBlackSalt: true } : {}),
  };

  return {
    spec,
    complexity: classifyOrderComplexity(spec),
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
  if (spec.includeBhajaMasala) parts.push('roasted Bhaja Masala');
  if (spec.includeBlackSalt) parts.push('a pinch of Bit Lobon');
  if (parts.length === 0) return '';
  return ` plus ${parts.join(' and ')}`;
}

/**
 * Formats an authoritative, concise summary string that strictly matches `spec`.
 */
export function formatOrderSummary(
  spec: FuchkaOrderSpec,
  isUsualOrder = false,
): string {
  const spiceTitle =
    spec.spiceLevel === 'spicy'
      ? 'Spicy'
      : spec.spiceLevel === 'mild'
        ? 'Mild'
        : 'Medium';
  const tokTitle = spec.tokLevel === 'extra' ? 'Extra Tok' : 'Regular Tok';
  const parts: string[] = [
    isUsualOrder ? 'The Usual' : 'Classic Fuchka',
    `${spec.pieceCount} Pieces`,
    spiceTitle,
  ];
  if (!spec.includeOnion) parts.push('No Onions');
  if (!spec.includeCilantro) parts.push('No Cilantro');
  parts.push(tokTitle);

  const seasonings: string[] = [];
  if (spec.includeBhajaMasala) seasonings.push('Bhaja Masala');
  if (spec.includeBlackSalt) seasonings.push('Bit Lobon');

  const base = parts.join(' · ');
  return seasonings.length > 0 ? `${base} + ${seasonings.join(' & ')}` : base;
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
  const tokPart =
    spec.tokLevel === 'extra'
      ? 'extra (2×) tamarind tok'
      : 'regular (1×) tamarind tok';

  const extras: string[] = [];
  if (spec.includeBhajaMasala) extras.push('roasted Bhaja Masala');
  if (spec.includeBlackSalt) extras.push('a pinch of Bit Lobon');
  const extraClause =
    extras.length > 0 ? ` Don't forget ${extras.join(' and ')}!` : '';

  return `${capPiece} crispy shells with Aloo & Chola, ${onionPart}, ${cilantroPart}, ${spicePart}, and ${tokPart}.${extraClause}`;
}

/**
 * Generates natural-language order dialogue tailored to the customer's personality
 * and returning status while guaranteeing 100% agreement with `spec`.
 */
export function buildRequestDialogue(params: {
  readonly spec: FuchkaOrderSpec;
  readonly character: CustomerDefinition;
  readonly personality: CustomerPersonalityProfile;
  readonly isReturning: boolean;
  readonly isUsualOrder: boolean;
  readonly rng: () => number;
}): string {
  const { spec, personality, isReturning, isUsualOrder, rng } = params;
  const pieceWord = PIECE_WORDS[spec.pieceCount] ?? String(spec.pieceCount);
  const spiceDesc = describeSpiceNatural(spec.spiceLevel, rng);
  const tokDesc = describeTokNatural(spec.tokLevel, rng);
  const garnishDesc = describeGarnishNatural(spec);
  const seasoningDesc = describeSeasoningsNatural(spec);

  const coreOrder = `${pieceWord} fuchka, ${spiceDesc}, ${garnishDesc}, and ${tokDesc}${seasoningDesc}`;

  if (isReturning && isUsualOrder) {
    switch (personality.dialogueStyle) {
      case 'familiar':
        return pickFrom(
          [
            `Good to be back! The usual for me—${coreOrder}, please!`,
            `Back again! You know my favorite: ${coreOrder}.`,
            `Couldn't walk past without stopping in! My usual: ${coreOrder}!`,
          ],
          rng,
        );
      case 'direct':
        return pickFrom(
          [
            `Tight schedule again—my usual: ${coreOrder}. Quick as you can!`,
            `Back for a fast plate: ${coreOrder}, please.`,
          ],
          rng,
        );
      case 'bold_spice':
        return pickFrom(
          [
            `I've been craving that chili kick all day! My usual: ${coreOrder}!`,
            `Back for the heat! Give me ${coreOrder}, please!`,
          ],
          rng,
        );
      case 'discerning':
        return pickFrom(
          [
            `You earned a return visit. Same exact plate: ${coreOrder}.`,
            `Back for that precision—${coreOrder}, please.`,
          ],
          rng,
        );
      case 'curious':
        return pickFrom(
          [
            `Okay, I'm officially hooked now! Can I get ${coreOrder} again?`,
            `I had to come back for more! ${coreOrder}, please!`,
          ],
          rng,
        );
      case 'warm':
      default:
        return pickFrom(
          [
            `Hello again, friend! Just my favorite today: ${coreOrder}, please.`,
            `So lovely to see you! Could I have ${coreOrder} again?`,
          ],
          rng,
        );
    }
  }

  // Non-usual or first-visit templates shaped by personality voice
  switch (personality.dialogueStyle) {
    case 'familiar':
      return pickFrom(
        [
          isReturning
            ? `Switching it up today! Could I try ${coreOrder}?`
            : `Hi! I've been craving your fuchka—can I get ${coreOrder}?`,
          `Hey there! Let's go with ${coreOrder}, please!`,
        ],
        rng,
      );
    case 'curious':
      return pickFrom(
        [
          isReturning
            ? `Feeling adventurous today! Let me try ${coreOrder}, please!`
            : `Hi! I've never tried fuchka before—could I start with ${coreOrder}?`,
          isReturning
            ? `I'm still exploring the menu—could you make ${coreOrder}?`
            : `These crispy puffs smell amazing! May I try ${coreOrder}?`,
        ],
        rng,
      );
    case 'direct':
      return pickFrom(
        [
          `Quick stop—${coreOrder}. Appreciate the speed!`,
          `In a bit of a rush. Can I grab ${coreOrder}?`,
          `Short lunch break today: ${coreOrder}, please.`,
        ],
        rng,
      );
    case 'discerning':
      return pickFrom(
        [
          `I'm quite particular about balance: ${coreOrder}, please.`,
          `Precision makes the plate—could you prepare ${coreOrder}?`,
          `Let's be exact today: ${coreOrder}.`,
        ],
        rng,
      );
    case 'bold_spice':
      return pickFrom(
        [
          `Don't hold back on the flavor! Hit me with ${coreOrder}!`,
          `Craving something punchy today—can I get ${coreOrder}?`,
          `Bring the heat! I'd love ${coreOrder}, please!`,
        ],
        rng,
      );
    case 'warm':
    default:
      return pickFrom(
        [
          `What a cozy counter! Could I please have ${coreOrder}?`,
          `Good to see you! I'd love ${coreOrder}, whenever you're ready.`,
          `It smells wonderful in here! May I order ${coreOrder}?`,
        ],
        rng,
      );
  }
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
  } else {
    const generated = generateOrderSpecForCustomer(character, {
      dayNumber: options.dayNumber,
      visitCount,
      unlockedIngredients: options.unlockedIngredients,
      random: rng,
    });
    spec = generated.spec;
    complexity = generated.complexity;
    isUsualOrder = generated.isUsualOrder;
  }

  const requestDialogue = buildRequestDialogue({
    spec,
    character,
    personality,
    isReturning,
    isUsualOrder,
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
    isUsualOrder,
    isReturningCustomer: isReturning,
    summary,
    requestDialogue,
    clarificationDialogue,
    waitingDialogue: pickFrom(character.waitingLines, rng),
    readyDialogue: pickFrom(character.readyLines, rng),
    spec,
  };
}
