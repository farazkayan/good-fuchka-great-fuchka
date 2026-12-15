import type { AssetKey } from '../assets/assetManifest';
import type { FuchkaOrderSpec } from '../prep/recipes';
import type {
  CustomerPersonalityId,
  CustomerPreferenceProfile,
} from './customerPersonalities';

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

export interface CustomerVisualConfig {
  readonly neutralTexture: AssetKey;
  readonly explainingTexture: AssetKey;
  readonly happyTexture: AssetKey;
  /** Horizontal anchor inside the 450x490 canvas (Clara uses 0.37, centered cast uses 0.5). */
  readonly originX: number;
  readonly baseScale: number;
  readonly entranceStyle: CustomerEntranceStyle;
}

export interface CustomerDefinition {
  readonly id: string;
  readonly name: string;
  readonly archetype: CustomerArchetype;
  /** Behavioral personality category driving patience, order complexity, dialogue, and reactions. */
  readonly personalityId: CustomerPersonalityId;
  readonly titleTag: string;
  readonly isRegular: boolean;
  readonly spawnWeight: number;
  /** Patience multiplier (lower = less patient, higher = relaxed). */
  readonly patienceLevel: 'low' | 'medium' | 'high';
  /** Tip generosity multiplier applied to accurate orders. */
  readonly tipMultiplier: number;
  /** Stable food preferences retained across visits and used for natural order generation. */
  readonly preferences: CustomerPreferenceProfile;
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
  /** Cumulative accuracy percentage across completed visits for lightweight satisfaction history. */
  readonly totalAccuracySum?: number;
  /** Summary of the customer's most recent completed order. */
  readonly lastOrderSummary?: string;
}
