import type { CustomerArchetype } from '../customers/customerTypes';

export type PatienceTier =
  | 'happy'
  | 'waiting'
  | 'impatient'
  | 'very_impatient'
  | 'left';

export interface PatienceThresholds {
  /** 75–100% = Happy */
  readonly happyMin: number;
  /** 51–74% = Waiting normally */
  readonly waitingMin: number;
  /** 26–50% = Impatient */
  readonly impatientMin: number;
  /** 1–25% = Very impatient */
  readonly veryImpatientMin: number;
  /** 0% = Customer leaves */
  readonly leftAt: number;
}

export interface OrderComplexityPatienceBonus {
  /** Base comfortable patience budget (in seconds) for a simple 4-piece mild regular-tok order. */
  readonly baseSeconds: number;
  /** Extra time per additional shell beyond 4 pieces. */
  readonly secondsPerExtraShell: number;
  /** Extra time when red onions are requested. */
  readonly onionBonusSeconds: number;
  /** Extra time when fresh cilantro is requested. */
  readonly cilantroBonusSeconds: number;
  /** Extra time per green chili spice tier (medium = 1, spicy = 2). */
  readonly spiceLevelBonusSeconds: number;
  /** Extra time when extra (2x) tamarind tok is requested. */
  readonly extraTokBonusSeconds: number;
}

export const PATIENCE_THRESHOLDS: PatienceThresholds = {
  happyMin: 75,
  waitingMin: 51,
  impatientMin: 26,
  veryImpatientMin: 1,
  leftAt: 0,
} as const;

export const PATIENCE_CONFIG = {
  MAX_PATIENCE: 100,
  MIN_PATIENCE: 0,
  /** Reasonable GPGP-style penalty when asking "What?" to clarify an order. */
  CLARIFICATION_PENALTY: 8,
  /** Maximum frame delta (seconds) so tab switches or frame hiccups never cause jumps. */
  MAX_DELTA_SECONDS: 0.1,
  /** Satisfaction reputation delta when a customer abandons at 0% patience. */
  ABANDONMENT_HAPPINESS_DELTA: -14,
} as const;

export const ORDER_COMPLEXITY_PATIENCE: OrderComplexityPatienceBonus = {
  baseSeconds: 72,
  secondsPerExtraShell: 6,
  onionBonusSeconds: 4,
  cilantroBonusSeconds: 4,
  spiceLevelBonusSeconds: 4,
  extraTokBonusSeconds: 5,
} as const;

/**
 * Moderate, balanced customer personality decay multipliers.
 * > 1.0 loses patience slightly faster; < 1.0 waits more patiently.
 */
export const ARCHETYPE_DECAY_MODIFIERS: Readonly<Record<CustomerArchetype, number>> = {
  impatient_worker: 1.2,
  particular_critic: 1.14,
  quiet_minimalist: 1.02,
  enthusiastic_foodie: 0.92,
  indecisive_creative: 0.92,
  budget_student: 0.9,
  curious_first_timer: 0.9,
  humorous_local: 0.88,
  quirky_podcaster: 0.88,
  friendly_regular: 0.86,
  neighborhood_bookseller: 0.85,
  chatty_elder: 0.82,
};

export const PATIENCE_LEVEL_FALLBACK_MODIFIERS = {
  low: 1.16,
  medium: 1.0,
  high: 0.88,
} as const;

/**
 * Tip multipliers applied according to remaining patience tier when food is delivered.
 * Food accuracy is evaluated separately; patience adjusts service tip generosity.
 */
export const PATIENCE_TIP_MULTIPLIERS: Readonly<Record<PatienceTier, number>> = {
  happy: 1.0,
  waiting: 0.85,
  impatient: 0.5,
  very_impatient: 0.2,
  left: 0,
};
