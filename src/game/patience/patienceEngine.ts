import { getPersonalityProfile } from '../customers/customerPersonalities';
import type { CustomerDefinition } from '../customers/customerTypes';
import type { FuchkaOrderSpec } from '../prep/recipes';
import { roundCurrency } from '../day/economy';
import {
  ARCHETYPE_DECAY_MODIFIERS,
  ORDER_COMPLEXITY_PATIENCE,
  PATIENCE_CONFIG,
  PATIENCE_LEVEL_FALLBACK_MODIFIERS,
  PATIENCE_THRESHOLDS,
  PATIENCE_TIP_MULTIPLIERS,
  type PatienceThresholds,
  type PatienceTier,
} from './patienceConfig';
import type { CustomerPatienceState } from './patienceTypes';

export function clampPatienceValue(value: number): number {
  if (!Number.isFinite(value)) {
    return PATIENCE_CONFIG.MAX_PATIENCE;
  }
  return Math.max(
    PATIENCE_CONFIG.MIN_PATIENCE,
    Math.min(PATIENCE_CONFIG.MAX_PATIENCE, value),
  );
}

/**
 * Converts float patience (0..100) into an honest integer percentage:
 * - Strictly 0 only when patience has actually reached 0.
 * - At least 1 while any fraction above 0 remains so the HUD never shows 0% before abandonment.
 */
export function toDisplayPatiencePercent(value: number): number {
  const clamped = clampPatienceValue(value);
  if (clamped <= 0) {
    return 0;
  }
  return Math.max(1, Math.min(100, Math.round(clamped)));
}

export function resolvePatienceTier(
  displayPercent: number,
  thresholds: PatienceThresholds = PATIENCE_THRESHOLDS,
): PatienceTier {
  if (displayPercent <= thresholds.leftAt) {
    return 'left';
  }
  if (displayPercent >= thresholds.happyMin) {
    return 'happy';
  }
  if (displayPercent >= thresholds.waitingMin) {
    return 'waiting';
  }
  if (displayPercent >= thresholds.impatientMin) {
    return 'impatient';
  }
  return 'very_impatient';
}

/**
 * Computes fair order-complexity patience budget (in seconds) so larger,
 * more customized fuchka plates grant extra preparation time.
 */
export function calculateOrderPatienceBudgetSeconds(spec: FuchkaOrderSpec): number {
  const extraShells = Math.max(0, spec.pieceCount - 4);
  const spiceTier =
    spec.spiceLevel === 'spicy' ? 2 : spec.spiceLevel === 'medium' ? 1 : 0;

  const isDoi = spec.dish === 'doi_fuchka';
  const doiWorkflowBonus = isDoi
    ? 6 +
      (spec.doiLevel === 'extra' ? 4 : 0) +
      (spec.chutneyLevel === 'extra' ? 4 : 0) +
      (spec.includeSev ? 3 : 0) +
      (spec.includeCucumber ? 3 : 0)
    : 0;

  const specialtyBonus =
    (spec.includeBhajaMasala ? 4 : 0) +
    (spec.includeBlackSalt ? 4 : 0) +
    (spec.includeEgg ? 5 : 0) +
    (spec.includeMustardOil ? 4 : 0) +
    (spec.includeNagaChili ? 4 : 0) +
    (spec.includeLime ? 4 : 0) +
    (spec.includeMint ? 4 : 0) +
    (spec.includeKhejurGur ? 4 : 0);

  return (
    ORDER_COMPLEXITY_PATIENCE.baseSeconds +
    extraShells * ORDER_COMPLEXITY_PATIENCE.secondsPerExtraShell +
    (spec.includeOnion ? ORDER_COMPLEXITY_PATIENCE.onionBonusSeconds : 0) +
    (spec.includeCilantro ? ORDER_COMPLEXITY_PATIENCE.cilantroBonusSeconds : 0) +
    spiceTier * ORDER_COMPLEXITY_PATIENCE.spiceLevelBonusSeconds +
    (!isDoi && spec.tokLevel === 'extra'
      ? ORDER_COMPLEXITY_PATIENCE.extraTokBonusSeconds
      : 0) +
    doiWorkflowBonus +
    specialtyBonus
  );
}

export function getCustomerPatienceModifier(
  character: CustomerDefinition,
): number {
  const personalityMod = getPersonalityProfile(
    character.personalityId,
  ).patienceDrainMultiplier;
  const archetypeMod =
    ARCHETYPE_DECAY_MODIFIERS[character.archetype] ??
    PATIENCE_LEVEL_FALLBACK_MODIFIERS[character.patienceLevel];
  return Math.round(((personalityMod + archetypeMod) / 2) * 100) / 100;
}

export interface CreatePatienceOptions {
  /** Future restaurant upgrades multiplier (< 1.0 slows patience decay). Defaults to 1.0. */
  readonly upgradeDecayMultiplier?: number;
}

export function createCustomerPatienceState(
  spec: FuchkaOrderSpec,
  character: CustomerDefinition,
  options: CreatePatienceOptions = {},
): CustomerPatienceState {
  const upgradeMult = Math.max(0.25, options.upgradeDecayMultiplier ?? 1);
  const complexitySeconds = calculateOrderPatienceBudgetSeconds(spec);
  const personalityMod = getCustomerPatienceModifier(character);
  const effectiveBudgetSeconds = complexitySeconds / (personalityMod * upgradeMult);
  const decayPerSecond = PATIENCE_CONFIG.MAX_PATIENCE / effectiveBudgetSeconds;

  return {
    current: PATIENCE_CONFIG.MAX_PATIENCE,
    displayPercent: PATIENCE_CONFIG.MAX_PATIENCE,
    tier: 'happy',
    totalBudgetSeconds: Math.round(effectiveBudgetSeconds * 10) / 10,
    decayPerSecond,
    clarificationPenaltyApplied: false,
    abandoned: false,
    frozen: false,
  };
}

/**
 * Advances active customer patience smoothly using clamped delta time.
 * Never decreases while frozen, already abandoned, or on zero/negative delta.
 */
export function tickCustomerPatience(
  patience: CustomerPatienceState,
  deltaMs: number,
  speedMultiplier = 1,
): CustomerPatienceState {
  if (
    patience.frozen ||
    patience.abandoned ||
    patience.current <= 0 ||
    deltaMs <= 0 ||
    speedMultiplier <= 0
  ) {
    return patience;
  }

  const clampedDeltaSec = Math.min(
    deltaMs / 1000,
    PATIENCE_CONFIG.MAX_DELTA_SECONDS,
  );
  const drop = clampedDeltaSec * patience.decayPerSecond * speedMultiplier;
  const nextCurrent = clampPatienceValue(patience.current - drop);
  const nextDisplay = toDisplayPatiencePercent(nextCurrent);
  const nextTier = resolvePatienceTier(nextDisplay);

  return {
    ...patience,
    current: nextCurrent,
    displayPercent: nextDisplay,
    tier: nextTier,
  };
}

/**
 * Deducts a configurable clarification penalty once per order.
 * Prevents repeated button taps from deducting patience multiple times.
 */
export function applyClarificationPatiencePenalty(
  patience: CustomerPatienceState,
  penalty: number = PATIENCE_CONFIG.CLARIFICATION_PENALTY,
): {
  readonly patience: CustomerPatienceState;
  readonly applied: boolean;
  readonly deductedAmount: number;
} {
  if (
    patience.clarificationPenaltyApplied ||
    patience.abandoned ||
    patience.current <= 0
  ) {
    return { patience, applied: false, deductedAmount: 0 };
  }

  const safePenalty = Math.max(0, penalty);
  const nextCurrent = clampPatienceValue(patience.current - safePenalty);
  const nextDisplay = toDisplayPatiencePercent(nextCurrent);
  const nextTier = resolvePatienceTier(nextDisplay);

  return {
    applied: true,
    deductedAmount: Math.round(patience.current - nextCurrent),
    patience: {
      ...patience,
      current: nextCurrent,
      displayPercent: nextDisplay,
      tier: nextTier,
      clarificationPenaltyApplied: true,
    },
  };
}

export function markPatienceFrozen(
  patience: CustomerPatienceState,
  frozen: boolean,
): CustomerPatienceState {
  if (patience.frozen === frozen) {
    return patience;
  }
  return {
    ...patience,
    frozen,
  };
}

export function markPatienceAbandoned(
  patience: CustomerPatienceState,
): CustomerPatienceState {
  if (patience.abandoned && patience.current === 0) {
    return patience;
  }
  return {
    ...patience,
    current: 0,
    displayPercent: 0,
    tier: 'left',
    abandoned: true,
    frozen: true,
  };
}

export function calculatePatienceAdjustedTip(
  rawTip: number,
  tier: PatienceTier,
): number {
  const multiplier = PATIENCE_TIP_MULTIPLIERS[tier] ?? 1;
  return roundCurrency(Math.max(0, rawTip) * multiplier);
}
