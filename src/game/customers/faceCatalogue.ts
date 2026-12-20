import { CANONICAL_ROSTER_ENTRIES } from './canonicalRosterData';
import type {
  CharacterPortraitManifest,
  PortraitManifestCharacterEntry,
} from './art/portraitTypes';
import rawManifest from './art/characterPortraitManifest.json';
import { buildCanonicalCustomerBundle } from './individualPersonalities';
import type {
  CustomerDefinition,
  CustomerOrderVariant,
} from './customerTypes';

export const CHARACTER_PORTRAIT_MANIFEST: CharacterPortraitManifest =
  rawManifest as unknown as CharacterPortraitManifest;

export const PORTRAIT_MANIFEST_BY_ID: ReadonlyMap<
  string,
  PortraitManifestCharacterEntry
> = new Map(CHARACTER_PORTRAIT_MANIFEST.characters.map((c) => [c.faceId, c]));

function buildDefaultOrderVariantsForFace(
  displayName: string,
  bundle: ReturnType<typeof buildCanonicalCustomerBundle>,
): readonly CustomerOrderVariant[] {
  const pref = bundle.preferences;
  const pieces = pref.preferredPieceCount;
  const spice = pref.preferredSpice;
  const tok = pref.preferredTok;
  const spiceLabel =
    spice === 'spicy' ? 'Spicy' : spice === 'mild' ? 'Mild' : 'Medium';
  const tokLabel = tok === 'extra' ? 'Extra Tok' : 'Regular Tok';
  const garnishDesc =
    pref.prefersOnion && pref.prefersCilantro
      ? 'red onions and cilantro'
      : pref.prefersOnion
        ? 'red onions, no cilantro'
        : pref.prefersCilantro
          ? 'cilantro, no onions'
          : 'no onions or cilantro';

  return [
    {
      spec: {
        dish: 'classic_fuchka',
        pieceCount: pieces,
        spiceLevel: spice,
        tokLevel: tok,
        includeOnion: pref.prefersOnion,
        includeCilantro: pref.prefersCilantro,
      },
      summary: `1× ${displayName}'s Plate · ${pieces} Pieces · ${spiceLabel} · ${tokLabel}`,
      requestLines: [
        `${bundle.voiceLines.firstVisitOpeners[0]} Could I get ${pieces} ${spiceLabel.toLowerCase()} fuchka with ${garnishDesc} and ${tokLabel.toLowerCase()}?`,
      ],
      returningRequestLines: [
        `${bundle.voiceLines.returningUsualOpeners[0]} ${pieces} ${spiceLabel.toLowerCase()} fuchka, ${garnishDesc}, and ${tokLabel.toLowerCase()}, please!`,
      ],
      clarificationLine: `${pieces} crispy shells with Aloo & Chola, ${garnishDesc}, ${spiceLabel.toLowerCase()} spice, and ${tokLabel.toLowerCase()}.`,
    },
  ];
}

/**
 * Authoritative 180-entry canonical customer catalogue (FACE_001–FACE_180).
 * Every customer definition is built strictly 1:1 from CANONICAL_ROSTER_ENTRIES
 * so portrait, FACE ID, display name, demographics, and personality can NEVER diverge.
 */
export const CANONICAL_FACE_CUSTOMERS: readonly CustomerDefinition[] =
  CANONICAL_ROSTER_ENTRIES.map((entry) => {
    const bundle = buildCanonicalCustomerBundle(entry);
    return {
      id: entry.faceId,
      faceId: entry.faceId,
      name: bundle.displayName,
      canonicalProfile: entry,
      populationTier: 'canonical' as const,
      archetype: bundle.archetype,
      personalityId: bundle.personalityId,
      individualPersonality: bundle.individualPersonality,
      titleTag: bundle.titleTag,
      neighborhoodNote: bundle.neighborhoodNote,
      isRegular: bundle.behaviorTraits.repeatVisitTendency >= 1.2,
      spawnWeight: 1.0,
      patienceLevel: bundle.patienceLevel,
      tipMultiplier: bundle.tipMultiplier,
      behaviorTraits: bundle.behaviorTraits,
      preferences: bundle.preferences,
      voiceLines: bundle.voiceLines,
      visuals: {
        faceId: entry.faceId,
        originX: 0.5,
        baseScale: 1.0,
        entranceStyle: bundle.entranceStyle,
      },
      orderVariants: buildDefaultOrderVariantsForFace(bundle.displayName, bundle),
      waitingLines: bundle.waitingLines,
      readyLines: bundle.readyLines,
      reactions: bundle.reactions,
    };
  });

/** Backward-compatible alias for the canonical 180-entry catalogue. */
export const ILLUSTRATED_FACE_CUSTOMERS = CANONICAL_FACE_CUSTOMERS;

export const CANONICAL_FACE_BY_ID: ReadonlyMap<string, CustomerDefinition> =
  new Map(CANONICAL_FACE_CUSTOMERS.map((c) => [c.id, c]));

export const ILLUSTRATED_FACE_BY_ID = CANONICAL_FACE_BY_ID;

export function getCanonicalCustomer(
  faceId: string,
): CustomerDefinition | undefined {
  return CANONICAL_FACE_BY_ID.get(faceId);
}

export const getIllustratedFaceCustomer = getCanonicalCustomer;

export function isIllustratedFaceId(customerId: string): boolean {
  return CANONICAL_FACE_BY_ID.has(customerId);
}
