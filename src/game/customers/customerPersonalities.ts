import type {
  ChutneyPreference,
  DoiPreference,
  SpicePreference,
  TokPreference,
} from '../prep/recipes';
import type { CustomerArchetype } from './customerTypes';

/**
 * Six core behavioral personality archetypes that drive observable gameplay
 * differences through data rather than hardcoded customer conditionals.
 */
export type CustomerPersonalityId =
  | 'regular'
  | 'first_timer'
  | 'busy_commuter'
  | 'detail_foodie'
  | 'friendly'
  | 'spice_enthusiast';

export type OrderComplexity = 'simple' | 'moderate' | 'particular';

export interface CustomerPersonalityProfile {
  readonly id: CustomerPersonalityId;
  readonly label: string;
  readonly shortBadge: string;
  readonly description: string;
  /** Patience drain multiplier (> 1.0 drains faster, < 1.0 waits more calmly). */
  readonly patienceDrainMultiplier: number;
  /** Probability [0..1] of requesting customisations (exclusions/extra tok/seasonings) when unlocked by day progression. */
  readonly customizationTendency: number;
  /** Probability [0..1] of ordering their signature favourite when returning. */
  readonly favoriteOrderChance: number;
  /** Preferred complexity floor/ceiling bias ('simple' | 'moderate' | 'particular'). */
  readonly preferredComplexity: OrderComplexity;
  /** Subtle tip generosity modifier around 1.0 (kept balanced across archetypes). */
  readonly tipTendency: number;
  /** Extra tip ratio bonus when served accurately while still in the 'happy' patience band. */
  readonly fastServiceTipBonus: number;
  /** Satisfaction delta adjustment for minor mistakes (+ relieves penalty, - makes foodie stricter). */
  readonly minorMistakeSatisfactionAdjust: number;
  /** Satisfaction delta bonus for perfect orders (kept subtle). */
  readonly perfectSatisfactionBonus: number;
  /** Whether this archetype prefers spicy orders by default. */
  readonly spiceBias: 'any' | 'mild_or_medium' | 'spicy_preferred';
  /** Dialogue voice category used by natural-language order & reaction builders. */
  readonly dialogueStyle:
    | 'familiar'
    | 'curious'
    | 'direct'
    | 'discerning'
    | 'warm'
    | 'bold_spice';
}

export interface CustomerPreferenceProfile {
  readonly preferredPieceCount: 3 | 4 | 5 | 6;
  readonly preferredSpice: SpicePreference;
  readonly preferredTok: TokPreference;
  readonly prefersOnion: boolean;
  readonly prefersCilantro: boolean;
  /** Whether this customer likes roasted Bhaja Masala when the player has unlocked it. */
  readonly likesBhajaMasala?: boolean;
  /** Whether this customer likes Bit Lobon (Black Salt) when the player has unlocked it. */
  readonly likesBlackSalt?: boolean;
  /** Whether this customer enjoys Aloo-Egg Fuchka (grated boiled dim). */
  readonly likesBoiledEgg?: boolean;
  /** Whether this customer enjoys Shorisha Fuchka (raw Bengali mustard oil). */
  readonly likesMustardOil?: boolean;
  /** Whether this customer enjoys Lebu Tok (fresh lime squeeze). */
  readonly likesLime?: boolean;
  /** Whether this customer enjoys Pudina Tok (fresh mint infusion). */
  readonly likesFreshMint?: boolean;
  /** Whether this customer enjoys Mishti-Tok (khejur gur date molasses). */
  readonly likesKhejurGur?: boolean;
  /** Whether this customer dares to order Sylheti Naga Jhal Fuchka. */
  readonly likesNagaChili?: boolean;
  /** Whether this customer loves ordering chilled Doi Fuchka once unlocked. */
  readonly likesDoiFuchka?: boolean;
  /** Preferred Sweet Doi richness when ordering Doi Fuchka. */
  readonly preferredDoi?: DoiPreference;
  /** Preferred Tamarind Chutney drizzle intensity when ordering Doi Fuchka. */
  readonly preferredChutney?: ChutneyPreference;
  /** Whether this customer loves Crunchy Sev on Doi Fuchka. */
  readonly likesSev?: boolean;
  /** Whether this customer loves Crisp Cucumber on Doi Fuchka. */
  readonly likesCucumber?: boolean;
  /** Concise human-readable summary shown in MyPad Neighbourhood once met. */
  readonly favoriteLabel: string;
}

export const CUSTOMER_PERSONALITIES: Readonly<
  Record<CustomerPersonalityId, CustomerPersonalityProfile>
> = {
  regular: {
    id: 'regular',
    label: 'Neighborhood Regular',
    shortBadge: 'Regular',
    description:
      'Knows the shop well, has a reliable favorite order, and chats with easy familiarity.',
    patienceDrainMultiplier: 0.88,
    customizationTendency: 0.45,
    favoriteOrderChance: 0.68,
    preferredComplexity: 'moderate',
    tipTendency: 1.04,
    fastServiceTipBonus: 0,
    minorMistakeSatisfactionAdjust: 0,
    perfectSatisfactionBonus: 1,
    spiceBias: 'any',
    dialogueStyle: 'familiar',
  },
  first_timer: {
    id: 'first_timer',
    label: 'Curious First-Timer',
    shortBadge: 'First-Timer',
    description:
      'New to the menu, asks straightforward requests, and gives a little extra grace while learning.',
    patienceDrainMultiplier: 0.9,
    customizationTendency: 0.25,
    favoriteOrderChance: 0.55,
    preferredComplexity: 'simple',
    tipTendency: 1.0,
    fastServiceTipBonus: 0,
    minorMistakeSatisfactionAdjust: 2,
    perfectSatisfactionBonus: 1,
    spiceBias: 'mild_or_medium',
    dialogueStyle: 'curious',
  },
  busy_commuter: {
    id: 'busy_commuter',
    label: 'Busy Commuter',
    shortBadge: 'In a Hurry',
    description:
      'Makes crisp, direct requests with tighter patience—and rewards fast, accurate service.',
    patienceDrainMultiplier: 1.18,
    customizationTendency: 0.4,
    favoriteOrderChance: 0.6,
    preferredComplexity: 'simple',
    tipTendency: 0.96,
    fastServiceTipBonus: 0.18,
    minorMistakeSatisfactionAdjust: -1,
    perfectSatisfactionBonus: 0,
    spiceBias: 'any',
    dialogueStyle: 'direct',
  },
  detail_foodie: {
    id: 'detail_foodie',
    label: 'Detail-Oriented Foodie',
    shortBadge: 'Foodie',
    description:
      'Notices every garnish and seasoning detail, orders particular combinations, and tips well for precision.',
    patienceDrainMultiplier: 1.08,
    customizationTendency: 0.78,
    favoriteOrderChance: 0.52,
    preferredComplexity: 'particular',
    tipTendency: 1.12,
    fastServiceTipBonus: 0,
    minorMistakeSatisfactionAdjust: -2,
    perfectSatisfactionBonus: 1,
    spiceBias: 'any',
    dialogueStyle: 'discerning',
  },
  friendly: {
    id: 'friendly',
    label: 'Friendly Neighbor',
    shortBadge: 'Friendly',
    description:
      'Brings warm conversation and generous patience to the counter.',
    patienceDrainMultiplier: 0.84,
    customizationTendency: 0.38,
    favoriteOrderChance: 0.6,
    preferredComplexity: 'moderate',
    tipTendency: 1.04,
    fastServiceTipBonus: 0,
    minorMistakeSatisfactionAdjust: 1,
    perfectSatisfactionBonus: 0,
    spiceBias: 'any',
    dialogueStyle: 'warm',
  },
  spice_enthusiast: {
    id: 'spice_enthusiast',
    label: 'Spice Enthusiast',
    shortBadge: 'Spice Lover',
    description:
      'Loves bold green-chili heat and celebrates when their spice preference is respected.',
    patienceDrainMultiplier: 0.96,
    customizationTendency: 0.6,
    favoriteOrderChance: 0.62,
    preferredComplexity: 'moderate',
    tipTendency: 1.08,
    fastServiceTipBonus: 0,
    minorMistakeSatisfactionAdjust: -1,
    perfectSatisfactionBonus: 1,
    spiceBias: 'spicy_preferred',
    dialogueStyle: 'bold_spice',
  },
} as const;

export const PERSONALITY_IDS: readonly CustomerPersonalityId[] = [
  'regular',
  'first_timer',
  'busy_commuter',
  'detail_foodie',
  'friendly',
  'spice_enthusiast',
];

/**
 * Clean data mapping from existing character archetype tags to the 6 behavioral
 * personality profiles (independent of appearance, name, or background).
 */
export const ARCHETYPE_TO_PERSONALITY: Readonly<
  Record<CustomerArchetype, CustomerPersonalityId>
> = {
  friendly_regular: 'regular',
  neighborhood_bookseller: 'regular',
  curious_first_timer: 'first_timer',
  impatient_worker: 'busy_commuter',
  quiet_minimalist: 'busy_commuter',
  particular_critic: 'detail_foodie',
  indecisive_creative: 'detail_foodie',
  chatty_elder: 'friendly',
  budget_student: 'friendly',
  enthusiastic_foodie: 'spice_enthusiast',
  quirky_podcaster: 'spice_enthusiast',
  humorous_local: 'spice_enthusiast',
};

export function getPersonalityProfile(
  personalityId: CustomerPersonalityId,
): CustomerPersonalityProfile {
  return CUSTOMER_PERSONALITIES[personalityId];
}

export function resolvePersonalityForArchetype(
  archetype: CustomerArchetype,
): CustomerPersonalityProfile {
  const id = ARCHETYPE_TO_PERSONALITY[archetype] ?? 'friendly';
  return CUSTOMER_PERSONALITIES[id];
}
