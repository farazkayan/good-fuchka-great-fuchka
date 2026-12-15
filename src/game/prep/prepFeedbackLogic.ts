import type { CustomerPersonalityId } from '../customers/customerPersonalities';
import type { CustomerEntranceStyle } from '../customers/customerTypes';
import type { PrepToolId } from './ingredients';
import { getPlateDishType, type GarnishType, type PlateState } from './prepState';
import type { OrderEvaluationTier } from './recipeEvaluator';
import type { FuchkaOrderSpec, SpicePreference } from './recipes';

/**
 * Centralized timing, touch-tolerance, and motion parameters for Task 011
 * preparation, serving, and customer feedback.
 */
export const PREP_FEEDBACK_CONFIG = {
  // Touch & tap ergonomics
  DRAG_START_THRESHOLD_PX: 12,
  SLOT_DRAG_THRESHOLD_PX: 16,
  SAME_TARGET_DEBOUNCE_MS: 115,
  ACTION_BUTTON_DEBOUNCE_MS: 220,

  // Flight & settle durations (ms)
  PLATE_PLACE_MS: 210,
  SHELL_FLIGHT_MS: 145,
  SHELL_SETTLE_MS: 120,
  CRACK_PRESS_MS: 55,
  CRACK_SETTLE_MS: 135,
  SCOOP_SWOOP_MS: 135,
  SCOOP_RETRACT_MS: 155,
  GARNISH_DROP_MS: 145,
  TOK_LADLE_TILT_MS: 165,
  TOK_POUR_HOLD_MS: 195,
  INVALID_NUDGE_MS: 65,
  HANDOFF_GLIDE_MS: 255,
  COUNTER_PLATE_ARRIVE_MS: 240,

  // Drag physics
  MAX_DRAG_TILT_DEG: 9,
  DRAG_TILT_SENSITIVITY: 0.42,
} as const;

/**
 * Returns a comfortable motion duration honoring the player's reduced-motion setting.
 * Non-essential decorative animations can check `reducedMotion` directly and skip;
 * essential state-change transitions use this helper to stay crisp without jarring leaps.
 */
export function getMotionDuration(
  baseMs: number,
  reducedMotion: boolean,
  minReducedMs = 45,
): number {
  if (!reducedMotion) {
    return baseMs;
  }
  return Math.min(baseMs, Math.max(minReducedMs, Math.round(baseMs * 0.25)));
}

/**
 * Deterministic slight handmade rotation and micro-offset per plate slot so every
 * fuchka on the banana-leaf plate looks naturally plated rather than cloned.
 */
export interface SlotNaturalTransform {
  readonly shellAngleDeg: number;
  readonly onionAngleDeg: number;
  readonly cilantroAngleDeg: number;
  readonly chiliAngleDeg: number;
}

const SLOT_NATURAL_TRANSFORMS: readonly SlotNaturalTransform[] = [
  { shellAngleDeg: -3.2, onionAngleDeg: 6, cilantroAngleDeg: -8, chiliAngleDeg: 5 },
  { shellAngleDeg: 2.8, onionAngleDeg: -5, cilantroAngleDeg: 7, chiliAngleDeg: -6 },
  { shellAngleDeg: -2.1, onionAngleDeg: 8, cilantroAngleDeg: -5, chiliAngleDeg: 9 },
  { shellAngleDeg: 3.5, onionAngleDeg: -7, cilantroAngleDeg: 6, chiliAngleDeg: -4 },
  { shellAngleDeg: -2.9, onionAngleDeg: 4, cilantroAngleDeg: -9, chiliAngleDeg: 7 },
  { shellAngleDeg: 2.2, onionAngleDeg: -6, cilantroAngleDeg: 5, chiliAngleDeg: -8 },
];

export function getSlotNaturalTransform(slotIndex: number): SlotNaturalTransform {
  const safeIdx = Math.abs(slotIndex) % SLOT_NATURAL_TRANSFORMS.length;
  return SLOT_NATURAL_TRANSFORMS[safeIdx]!;
}

/**
 * Computes subtle horizontal drag tilt in degrees from pointer velocity delta.
 */
export function computeDragTiltDeg(
  deltaX: number,
  reducedMotion: boolean,
): number {
  if (reducedMotion || !Number.isFinite(deltaX)) {
    return 0;
  }
  const raw = deltaX * PREP_FEEDBACK_CONFIG.DRAG_TILT_SENSITIVITY;
  return Math.max(
    -PREP_FEEDBACK_CONFIG.MAX_DRAG_TILT_DEG,
    Math.min(PREP_FEEDBACK_CONFIG.MAX_DRAG_TILT_DEG, raw),
  );
}

/**
 * Evaluates which slots and/or center katori can validly receive the currently
 * selected or dragged tool. Used for clear live target highlighting on desktop & touch.
 */
export interface ValidPrepTargets {
  readonly validSlotIndices: readonly number[];
  readonly katoriValid: boolean;
  readonly plateMatValid: boolean;
  readonly platterValid?: boolean;
}

export function getValidPrepTargets(
  plate: PlateState,
  toolId: PrepToolId | 'plate' | null,
): ValidPrepTargets {
  if (!plate.hasPlate) {
    return {
      validSlotIndices: [],
      katoriValid: false,
      plateMatValid: toolId === 'plate',
      platterValid: false,
    };
  }

  const isDoiPlatter = getPlateDishType(plate) === 'doi_fuchka';

  if (toolId === null) {
    // Bare hands can tap whole shells to crack them open
    const crackable: number[] = [];
    for (const slot of plate.slots) {
      if (slot.stage === 'whole') {
        crackable.push(slot.index);
      }
    }
    return {
      validSlotIndices: crackable,
      katoriValid: false,
      plateMatValid: false,
      platterValid: false,
    };
  }

  if (toolId === 'plate') {
    return {
      validSlotIndices: [],
      katoriValid: false,
      plateMatValid: false,
      platterValid: false,
    };
  }

  // Doi Fuchka platter-wide sauce & finishing tools
  if (isDoiPlatter) {
    if (toolId === 'shells' || toolId === 'aloo_chola') {
      const validSlotIndices: number[] = [];
      for (const slot of plate.slots) {
        if (toolId === 'shells' && slot.stage === 'empty') {
          validSlotIndices.push(slot.index);
        } else if (toolId === 'aloo_chola' && slot.stage === 'cracked') {
          validSlotIndices.push(slot.index);
        }
      }
      return {
        validSlotIndices,
        katoriValid: false,
        plateMatValid: false,
        platterValid: false,
      };
    }

    const placed = plate.slots.filter((s) => s.stage !== 'empty').length;
    const filled = plate.slots.filter((s) => s.stage === 'filled').length;
    const allFilled = placed > 0 && filled === placed;
    const doiLevel = plate.doiLevel ?? 0;
    const chutneyLevel = plate.chutneyLevel ?? 0;
    const toppings = plate.platterToppings ?? {};

    if (toolId === 'sweet_yogurt') {
      return {
        validSlotIndices: [],
        katoriValid: false,
        plateMatValid: false,
        platterValid: allFilled && doiLevel < 2,
      };
    }

    if (toolId === 'tamarind_chutney') {
      return {
        validSlotIndices: [],
        katoriValid: false,
        plateMatValid: false,
        platterValid: doiLevel >= 1 && chutneyLevel < 2,
      };
    }

    if (doiLevel >= 1) {
      let valid = false;
      if (toolId === 'sev_bhujia') valid = !toppings.hasSev;
      else if (toolId === 'crisp_cucumber') valid = !toppings.hasCucumber;
      else if (toolId === 'onion') valid = !toppings.hasOnion;
      else if (toolId === 'cilantro') valid = !toppings.hasCilantro;
      else if (toolId === 'chili') valid = (toppings.chiliLevel ?? 0) < 2;
      else if (toolId === 'bhaja_masala') valid = !toppings.hasBhajaMasala;
      else if (toolId === 'black_salt') valid = !toppings.hasBlackSalt;
      return {
        validSlotIndices: [],
        katoriValid: false,
        plateMatValid: false,
        platterValid: valid,
      };
    }

    return {
      validSlotIndices: [],
      katoriValid: false,
      plateMatValid: false,
      platterValid: false,
    };
  }

  if (
    toolId === 'sweet_yogurt' ||
    toolId === 'tamarind_chutney' ||
    toolId === 'sev_bhujia' ||
    toolId === 'crisp_cucumber'
  ) {
    return {
      validSlotIndices: [],
      katoriValid: false,
      plateMatValid: false,
      platterValid: false,
    };
  }

  if (toolId === 'tamarind_tok') {
    return {
      validSlotIndices: [],
      katoriValid: plate.tokLevel < 2,
      plateMatValid: false,
      platterValid: false,
    };
  }

  if (toolId === 'lime' || toolId === 'fresh_mint' || toolId === 'khejur_gur') {
    const tokAdd = plate.tokAdditions ?? {};
    const alreadyAdded =
      toolId === 'lime'
        ? Boolean(tokAdd.hasLime)
        : toolId === 'fresh_mint'
          ? Boolean(tokAdd.hasMint)
          : Boolean(tokAdd.hasKhejurGur);
    return {
      validSlotIndices: [],
      katoriValid: plate.tokLevel >= 1 && !alreadyAdded,
      plateMatValid: false,
      platterValid: false,
    };
  }

  const validSlotIndices: number[] = [];
  for (const slot of plate.slots) {
    if (toolId === 'shells') {
      if (slot.stage === 'empty') {
        validSlotIndices.push(slot.index);
      }
    } else if (toolId === 'aloo_chola') {
      if (slot.stage === 'cracked') {
        validSlotIndices.push(slot.index);
      }
    } else if (slot.stage === 'filled') {
      if (isGarnishApplicableToSlot(slot, toolId)) {
        validSlotIndices.push(slot.index);
      }
    }
  }

  return {
    validSlotIndices,
    katoriValid: false,
    plateMatValid: false,
    platterValid: false,
  };
}

function isGarnishApplicableToSlot(
  slot: PlateState['slots'][number],
  garnish: GarnishType,
): boolean {
  switch (garnish) {
    case 'onion':
      return !slot.hasOnion;
    case 'cilantro':
      return !slot.hasCilantro;
    case 'chili':
      return slot.chiliLevel < 2;
    case 'bhaja_masala':
      return !slot.hasBhajaMasala;
    case 'black_salt':
      return !slot.hasBlackSalt;
    case 'boiled_egg':
      return !slot.hasEgg;
    case 'mustard_oil':
      return !slot.hasMustardOil;
    case 'naga_chili':
      return !slot.hasNagaChili;
  }
}

/**
 * Live per-row status for the pinned OrderTicketCard, reflecting the player's
 * current plate against the active FuchkaOrderSpec without duplicating scoring logic.
 */
export type TicketRowStatus = 'pending' | 'met' | 'mismatch';

export interface OrderTicketProgress {
  readonly rowStatuses: readonly TicketRowStatus[];
  readonly allRequirementsMet: boolean;
}

function expectedChiliForSpice(spice: SpicePreference): 0 | 1 | 2 {
  switch (spice) {
    case 'mild':
      return 0;
    case 'medium':
      return 1;
    case 'spicy':
      return 2;
  }
}

export function getOrderTicketProgress(
  plate: PlateState,
  spec: FuchkaOrderSpec,
): OrderTicketProgress {
  const placed = plate.slots.filter((s) => s.stage !== 'empty');
  const filled = placed.filter((s) => s.stage === 'filled');
  const hasAnyFilled = filled.length > 0;
  const allPlacedFilled =
    placed.length === spec.pieceCount && filled.length === spec.pieceCount;
  const plateDish = getPlateDishType(plate);

  if (spec.dish === 'doi_fuchka') {
    const statuses: TicketRowStatus[] = [];
    const isCorrectDish = plate.hasPlate && plateDish === 'doi_fuchka';

    // Row 0: Shells
    if (!plate.hasPlate || placed.length === 0) {
      statuses.push('pending');
    } else if (placed.length === spec.pieceCount) {
      statuses.push('met');
    } else if (placed.length > spec.pieceCount) {
      statuses.push('mismatch');
    } else {
      statuses.push('pending');
    }

    // Row 1: Filling
    statuses.push(allPlacedFilled ? 'met' : 'pending');

    // Row 2: Sweet Doi
    const targetDoi = spec.doiLevel === 'extra' ? 2 : 1;
    const actualDoi = plate.doiLevel ?? 0;
    if (actualDoi === 0) {
      statuses.push('pending');
    } else if (actualDoi === targetDoi) {
      statuses.push('met');
    } else if (actualDoi > targetDoi) {
      statuses.push('mismatch');
    } else {
      statuses.push('pending');
    }

    // Row 3: Tamarind Chutney
    const targetChutney = spec.chutneyLevel === 'extra' ? 2 : 1;
    const actualChutney = plate.chutneyLevel ?? 0;
    if (actualChutney === 0) {
      statuses.push('pending');
    } else if (actualChutney === targetChutney) {
      statuses.push('met');
    } else if (actualChutney > targetChutney) {
      statuses.push('mismatch');
    } else {
      statuses.push('pending');
    }

    const toppings = plate.platterToppings ?? {};
    const doiReady = actualDoi >= 1;

    // Row 4: Onions
    if (!doiReady) {
      statuses.push('pending');
    } else if (spec.includeOnion) {
      statuses.push(toppings.hasOnion ? 'met' : 'pending');
    } else {
      statuses.push(toppings.hasOnion ? 'mismatch' : 'met');
    }

    // Row 5: Cilantro
    if (!doiReady) {
      statuses.push('pending');
    } else if (spec.includeCilantro) {
      statuses.push(toppings.hasCilantro ? 'met' : 'pending');
    } else {
      statuses.push(toppings.hasCilantro ? 'mismatch' : 'met');
    }

    // Row 6: Spice
    const targetChili = expectedChiliForSpice(spec.spiceLevel);
    const actualChili = toppings.chiliLevel ?? 0;
    if (!doiReady) {
      statuses.push('pending');
    } else if (actualChili > targetChili) {
      statuses.push('mismatch');
    } else if (actualChili === targetChili) {
      statuses.push('met');
    } else {
      statuses.push('pending');
    }

    // Optional rows (must match exact order in getOrderTicketLines)
    if (spec.includeSev) {
      statuses.push(doiReady && toppings.hasSev ? 'met' : 'pending');
    }
    if (spec.includeCucumber) {
      statuses.push(doiReady && toppings.hasCucumber ? 'met' : 'pending');
    }
    if (spec.includeBhajaMasala) {
      statuses.push(doiReady && toppings.hasBhajaMasala ? 'met' : 'pending');
    }
    if (spec.includeBlackSalt) {
      statuses.push(doiReady && toppings.hasBlackSalt ? 'met' : 'pending');
    }

    const hasUnrequestedExtras =
      (!spec.includeSev && Boolean(toppings.hasSev)) ||
      (!spec.includeCucumber && Boolean(toppings.hasCucumber)) ||
      (!spec.includeBhajaMasala && Boolean(toppings.hasBhajaMasala)) ||
      (!spec.includeBlackSalt && Boolean(toppings.hasBlackSalt)) ||
      plate.tokLevel > 0;

    const allRequirementsMet =
      isCorrectDish &&
      !hasUnrequestedExtras &&
      statuses.length > 0 &&
      statuses.every((status) => status === 'met');

    return {
      rowStatuses: statuses,
      allRequirementsMet,
    };
  }

  const statuses: TicketRowStatus[] = [];

  // Row 0: Shells count
  if (!plate.hasPlate || placed.length === 0) {
    statuses.push('pending');
  } else if (placed.length === spec.pieceCount) {
    statuses.push('met');
  } else if (placed.length > spec.pieceCount) {
    statuses.push('mismatch');
  } else {
    statuses.push('pending');
  }

  // Row 1: Filling (Aloo & Chola)
  if (!hasAnyFilled) {
    statuses.push('pending');
  } else if (allPlacedFilled) {
    statuses.push('met');
  } else {
    statuses.push('pending');
  }

  // Row 2: Onions
  const onionCount = filled.filter((s) => s.hasOnion).length;
  if (!hasAnyFilled) {
    statuses.push('pending');
  } else if (spec.includeOnion) {
    statuses.push(
      allPlacedFilled && onionCount === filled.length ? 'met' : 'pending',
    );
  } else {
    statuses.push(onionCount > 0 ? 'mismatch' : allPlacedFilled ? 'met' : 'pending');
  }

  // Row 3: Cilantro
  const cilantroCount = filled.filter((s) => s.hasCilantro).length;
  if (!hasAnyFilled) {
    statuses.push('pending');
  } else if (spec.includeCilantro) {
    statuses.push(
      allPlacedFilled && cilantroCount === filled.length ? 'met' : 'pending',
    );
  } else {
    statuses.push(
      cilantroCount > 0 ? 'mismatch' : allPlacedFilled ? 'met' : 'pending',
    );
  }

  // Row 4: Spice
  const targetChili = expectedChiliForSpice(spec.spiceLevel);
  if (!hasAnyFilled) {
    statuses.push('pending');
  } else if (filled.some((s) => s.chiliLevel > targetChili)) {
    statuses.push('mismatch');
  } else if (allPlacedFilled && filled.every((s) => s.chiliLevel === targetChili)) {
    statuses.push('met');
  } else {
    statuses.push('pending');
  }

  // Row 5: Tok
  const targetTok = spec.tokLevel === 'extra' ? 2 : 1;
  if (plate.tokLevel === 0) {
    statuses.push('pending');
  } else if (plate.tokLevel === targetTok) {
    statuses.push('met');
  } else if (plate.tokLevel > targetTok) {
    statuses.push('mismatch');
  } else {
    statuses.push('pending');
  }

  // Optional unlocked rows (must match exact order in getOrderTicketLines)
  if (spec.includeBhajaMasala) {
    const masalaCount = filled.filter((s) => Boolean(s.hasBhajaMasala)).length;
    statuses.push(
      allPlacedFilled && masalaCount === filled.length ? 'met' : 'pending',
    );
  }

  if (spec.includeBlackSalt) {
    const saltCount = filled.filter((s) => Boolean(s.hasBlackSalt)).length;
    statuses.push(
      allPlacedFilled && saltCount === filled.length ? 'met' : 'pending',
    );
  }

  if (spec.includeEgg) {
    const eggCount = filled.filter((s) => Boolean(s.hasEgg)).length;
    statuses.push(
      allPlacedFilled && eggCount === filled.length ? 'met' : 'pending',
    );
  }

  if (spec.includeMustardOil) {
    const oilCount = filled.filter((s) => Boolean(s.hasMustardOil)).length;
    statuses.push(
      allPlacedFilled && oilCount === filled.length ? 'met' : 'pending',
    );
  }

  if (spec.includeNagaChili) {
    const nagaCount = filled.filter((s) => Boolean(s.hasNagaChili)).length;
    statuses.push(
      allPlacedFilled && nagaCount === filled.length ? 'met' : 'pending',
    );
  }

  const tokAdd = plate.tokAdditions ?? {};
  if (spec.includeLime) {
    statuses.push(plate.tokLevel >= 1 && tokAdd.hasLime ? 'met' : 'pending');
  }
  if (spec.includeMint) {
    statuses.push(plate.tokLevel >= 1 && tokAdd.hasMint ? 'met' : 'pending');
  }
  if (spec.includeKhejurGur) {
    statuses.push(plate.tokLevel >= 1 && tokAdd.hasKhejurGur ? 'met' : 'pending');
  }

  const hasUnrequestedExtras =
    (!spec.includeBhajaMasala && filled.some((s) => Boolean(s.hasBhajaMasala))) ||
    (!spec.includeBlackSalt && filled.some((s) => Boolean(s.hasBlackSalt))) ||
    (!spec.includeEgg && filled.some((s) => Boolean(s.hasEgg))) ||
    (!spec.includeMustardOil && filled.some((s) => Boolean(s.hasMustardOil))) ||
    (!spec.includeNagaChili && filled.some((s) => Boolean(s.hasNagaChili))) ||
    (!spec.includeLime && Boolean(tokAdd.hasLime)) ||
    (!spec.includeMint && Boolean(tokAdd.hasMint)) ||
    (!spec.includeKhejurGur && Boolean(tokAdd.hasKhejurGur));

  const allRequirementsMet =
    plate.hasPlate &&
    plateDish === 'classic_fuchka' &&
    !hasUnrequestedExtras &&
    statuses.length > 0 &&
    statuses.every((status) => status === 'met');

  return {
    rowStatuses: statuses,
    allRequirementsMet,
  };
}

/**
 * Lightweight key-scoped timestamp guard to prevent accidental rapid touch double-taps
 * on the same slot or action button without blocking deliberate taps on different targets.
 */
export class ActionThrottleGuard {
  private readonly lastActionMs = new Map<string, number>();

  public tryAcquire(key: string, cooldownMs: number, nowMs = Date.now()): boolean {
    const prev = this.lastActionMs.get(key);
    if (prev !== undefined && nowMs - prev < cooldownMs) {
      return false;
    }
    this.lastActionMs.set(key, nowMs);
    return true;
  }

  public reset(): void {
    this.lastActionMs.clear();
  }
}

/**
 * Tracks per-category audio cooldowns and non-repeating variation indices so repeated
 * culinary interactions sound organic and never clip or buzz.
 */
export class SoundCooldownTracker {
  private readonly lastPlayedMs = new Map<string, number>();
  private readonly variantCursor = new Map<string, number>();

  public canPlay(category: string, cooldownMs: number, nowMs = Date.now()): boolean {
    const prev = this.lastPlayedMs.get(category);
    if (prev !== undefined && nowMs - prev < cooldownMs) {
      return false;
    }
    this.lastPlayedMs.set(category, nowMs);
    return true;
  }

  public nextVariant(category: string, count: number): number {
    if (count <= 1) {
      return 0;
    }
    const current = this.variantCursor.get(category) ?? 0;
    this.variantCursor.set(category, (current + 1) % count);
    return current;
  }

  public reset(): void {
    this.lastPlayedMs.clear();
    this.variantCursor.clear();
  }
}

/**
 * Maps order outcome + customer personality/movement style to a distinct, restrained
 * customer reaction animation profile.
 */
export type CustomerReactionStyle =
  | 'joyful_hop'
  | 'warm_sway'
  | 'brisk_nod'
  | 'impressed_sparkle'
  | 'polite_nod'
  | 'gentle_slump';

export interface CustomerReactionProfile {
  readonly style: CustomerReactionStyle;
  readonly showCelebrationSparkles: boolean;
  readonly showWarmAccent: boolean;
}

export function getCustomerReactionProfile(
  tier: OrderEvaluationTier,
  personalityId: CustomerPersonalityId,
  entranceStyle: CustomerEntranceStyle,
): CustomerReactionProfile {
  if (tier === 'needs_work') {
    return {
      style: 'gentle_slump',
      showCelebrationSparkles: false,
      showWarmAccent: false,
    };
  }

  if (tier === 'good') {
    return {
      style: entranceStyle === 'hurry' ? 'brisk_nod' : 'polite_nod',
      showCelebrationSparkles: false,
      showWarmAccent: true,
    };
  }

  // Perfect order: match customer personality & movement style
  if (personalityId === 'spice_enthusiast' || entranceStyle === 'bounce') {
    return {
      style: 'joyful_hop',
      showCelebrationSparkles: true,
      showWarmAccent: true,
    };
  }
  if (personalityId === 'busy_commuter' || entranceStyle === 'hurry') {
    return {
      style: 'brisk_nod',
      showCelebrationSparkles: true,
      showWarmAccent: true,
    };
  }
  if (personalityId === 'detail_foodie' || entranceStyle === 'quiet') {
    return {
      style: 'impressed_sparkle',
      showCelebrationSparkles: true,
      showWarmAccent: true,
    };
  }

  return {
    style: 'warm_sway',
    showCelebrationSparkles: true,
    showWarmAccent: true,
  };
}
