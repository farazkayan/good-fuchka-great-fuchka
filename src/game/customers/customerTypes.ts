import type {
  DishType,
  FuchkaOrderSpec,
  SpicePreference,
} from '../prep/recipes';
import type { FuchkaRecipeId } from '../prep/recipeCatalog';
import type { CanonicalRosterEntry } from './canonicalRosterData';
import type {
  CustomerBehaviorTraits,
  CustomerPersonalityId,
  CustomerPreferenceProfile,
} from './customerPersonalities';
import type { IndividualPersonalityProfile } from './individualPersonalities';

export type CustomerPopulationTier = 'canonical';

export type CustomerArchetype =
  | 'friendly_regular'
  | 'quirky_podcaster'
  | 'impatient_worker'
  | 'enthusiastic_foodie'
  | 'budget_student'
  | 'chatty_elder'
  | 'particular_critic'
  | 'curious_first_timer'
  | 'quiet_minimalist'
  | 'indecisive_creative'
  | 'neighborhood_bookseller'
  | 'humorous_local';

export type CustomerEntranceStyle = 'walk' | 'hurry' | 'stroll' | 'bounce' | 'quiet';

export interface CustomerOrderVariant {
  readonly spec: FuchkaOrderSpec;
  readonly summary: string;
  readonly requestLines: readonly string[];
  readonly returningRequestLines?: readonly string[];
  readonly clarificationLine: string;
}

export interface CustomerReactionPool {
  readonly perfect: readonly string[];
  readonly good: readonly string[];
  readonly needsWork: readonly string[];
}

export interface CustomerVoiceLines {
  readonly firstVisitOpeners: readonly string[];
  readonly returningHappyOpeners: readonly string[];
  readonly returningUsualOpeners: readonly string[];
  readonly returningAfterMistakeOpeners: readonly string[];
  readonly tryingNewOpeners: readonly string[];
  readonly doiExcitedOpeners?: readonly string[];
}

export interface CustomerVisualConfig {
  /** Authoritative permanent FACE ID (FACE_001..FACE_180). */
  readonly faceId: string;
  /** Horizontal anchor (0.5 centered for all canonical 28-panel portraits). */
  readonly originX: number;
  readonly baseScale: number;
  readonly entranceStyle: CustomerEntranceStyle;
}

export interface CustomerDefinition {
  /** Authoritative FACE ID (e.g. 'FACE_001'..'FACE_180'). */
  readonly id: string;
  readonly faceId: string;
  /** Player-facing display name (user-approved alias when provided, else exact canonical title). */
  readonly name: string;
  /** Immutable user-authored canonical roster facts (title, gender, age, origin, appearance, vibe). */
  readonly canonicalProfile: CanonicalRosterEntry;
  readonly populationTier: CustomerPopulationTier;
  readonly archetype: CustomerArchetype;
  readonly personalityId: CustomerPersonalityId;
  /** Derived gameplay personality traits kept cleanly separate from user-authored facts. */
  readonly individualPersonality: IndividualPersonalityProfile;
  readonly titleTag: string;
  readonly neighborhoodNote: string;
  readonly isRegular: boolean;
  readonly spawnWeight: number;
  readonly patienceLevel: 'low' | 'medium' | 'high';
  readonly tipMultiplier: number;
  readonly behaviorTraits: CustomerBehaviorTraits;
  readonly preferences: CustomerPreferenceProfile;
  readonly voiceLines: CustomerVoiceLines;
  readonly visuals: CustomerVisualConfig;
  readonly orderVariants: readonly CustomerOrderVariant[];
  readonly waitingLines: readonly string[];
  readonly readyLines: readonly string[];
  readonly reactions: CustomerReactionPool;
}

export interface CustomerVisitRecord {
  readonly customerId: string;
  readonly visitCount: number;
  readonly perfectCount: number;
  readonly lastTier: 'perfect' | 'good' | 'needs_work' | null;
  readonly lastVisitDay: number;
  readonly totalAccuracySum?: number;
  readonly lastOrderSummary?: string;
  readonly lastDish?: DishType;
  readonly lastRecipeId?: FuchkaRecipeId;
  readonly lastSpiceLevel?: SpicePreference;
  readonly doiVisitsCount?: number;
  readonly classicVisitsCount?: number;
}

/**
 * Archived historical visit record migrated from retired pre-overhaul IDs
 * (`clara`..`liam`, `sig_*`, `res_*`). Preserved read-only for history without
 * ever re-entering the live spawn pool or cross-assigning to a canonical FACE ID.
 */
export interface ArchivedLegacyCustomerRecord extends CustomerVisitRecord {
  readonly legacyName?: string;
  readonly archivedReason: 'retired_procedural_resident' | 'retired_legacy_cast';
}

/**
 * Compact persistent neighbourhood tracking state (preserved for save schema compatibility).
 */
export interface NeighbourhoodPopulationState {
  readonly worldSeed: string;
  readonly nextDynamicResidentSeq: number;
  readonly discoveredDynamicResidentIds: readonly string[];
}

export const DEFAULT_NEIGHBOURHOOD_WORLD_SEED = 'maple-row-canonical-180-v2';
export const FIRST_DYNAMIC_RESIDENT_SEQ = 501;

export function createInitialNeighbourhoodState(): NeighbourhoodPopulationState {
  return {
    worldSeed: DEFAULT_NEIGHBOURHOOD_WORLD_SEED,
    nextDynamicResidentSeq: FIRST_DYNAMIC_RESIDENT_SEQ,
    discoveredDynamicResidentIds: [],
  };
}
