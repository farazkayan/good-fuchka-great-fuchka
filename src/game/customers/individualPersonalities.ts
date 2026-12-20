import type { CanonicalRosterEntry } from './canonicalRosterData';
import type {
  CustomerBehaviorTraits,
  CustomerPersonalityId,
  CustomerPreferenceProfile,
} from './customerPersonalities';
import type {
  CustomerArchetype,
  CustomerEntranceStyle,
  CustomerReactionPool,
  CustomerVoiceLines,
} from './customerTypes';

export type CustomerTemperament =
  | 'calm'
  | 'warm'
  | 'brisk'
  | 'measured'
  | 'lively'
  | 'reserved'
  | 'wry'
  | 'earnest';

export type CustomerSociability =
  | 'quiet'
  | 'selective'
  | 'conversational'
  | 'gregarious';

export type CustomerExpressiveness =
  | 'understated'
  | 'balanced'
  | 'expressive'
  | 'animated';

export type CustomerHumourStyle =
  | 'dry'
  | 'playful'
  | 'observational'
  | 'gentle'
  | 'deadpan'
  | 'none';

export type CustomerConversationStyle =
  | 'storyteller'
  | 'concise'
  | 'inquisitive'
  | 'encouraging'
  | 'analytical'
  | 'banter';

export type CustomerOrderingHabit =
  | 'loyal_usual'
  | 'seasonal_explorer'
  | 'particular_customizer'
  | 'quick_grab'
  | 'adventurous_taster';

export type CustomerSpendingTendency =
  | 'budget_conscious'
  | 'steady'
  | 'generous_for_craft'
  | 'mood_driven';

export type CustomerReviewTendency =
  | 'detailed_critic'
  | 'warm_cheerleader'
  | 'short_and_honest'
  | 'story_reviewer'
  | 'rare_but_glowing';

/**
 * Derived gameplay personality traits for a canonical FACE_001–FACE_180 resident.
 * Stored cleanly separate from immutable user-authored facts in CanonicalRosterEntry
 * so gameplay tuning can evolve without mutating canonical biography data.
 */
export interface IndividualPersonalityProfile {
  readonly faceId: string;
  readonly roleTitle: string;
  readonly establishedVibe: string;
  readonly temperament: CustomerTemperament;
  readonly sociability: CustomerSociability;
  readonly patience: 'low' | 'medium' | 'high';
  readonly expressiveness: CustomerExpressiveness;
  readonly humourStyle: CustomerHumourStyle;
  readonly conversationStyle: CustomerConversationStyle;
  readonly orderingHabit: CustomerOrderingHabit;
  readonly spendingTendency: CustomerSpendingTendency;
  readonly reviewTendency: CustomerReviewTendency;
}

function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

function stripLeadingThe(title: string): string {
  return title.replace(/^The\s+/i, '').trim();
}

export interface AuthoredCanonicalCharacterBundle {
  readonly displayName: string;
  readonly titleTag: string;
  readonly neighborhoodNote: string;
  readonly archetype: CustomerArchetype;
  readonly personalityId: CustomerPersonalityId;
  readonly patienceLevel: 'low' | 'medium' | 'high';
  readonly tipMultiplier: number;
  readonly entranceStyle: CustomerEntranceStyle;
  readonly behaviorTraits: CustomerBehaviorTraits;
  readonly preferences: CustomerPreferenceProfile;
  readonly individualPersonality: IndividualPersonalityProfile;
  readonly voiceLines: CustomerVoiceLines;
  readonly waitingLines: readonly string[];
  readonly readyLines: readonly string[];
  readonly reactions: CustomerReactionPool;
}

/**
 * Derives coherent, non-stereotyped gameplay traits and character-grounded dialogue
 * directly from the user's authoritative CanonicalRosterEntry (`establishedVibe` and
 * `canonicalTitle`). Never infers or alters demographic attributes (gender, age, origin).
 */
export function buildCanonicalCustomerBundle(
  entry: CanonicalRosterEntry,
): AuthoredCanonicalCharacterBundle {
  const seed = fnv1a(`gfgf_canonical_gameplay_v2_${entry.faceId}`);
  const rng = makeRng(seed);

  const vibeLower = entry.establishedVibe.toLowerCase();
  const titleLower = entry.canonicalTitle.toLowerCase();
  const roleCore = stripLeadingThe(entry.canonicalTitle);

  // Derive temperament, sociability, conversation style, and gameplay archetype strictly
  // from the author's written establishedVibe & occupation (never from gender/age/origin)
  const isQuiet =
    /\b(quiet|quietly|reserved|reflective)\b/.test(vibeLower);
  const isEnergetic =
    /\b(energetic|lively|animated|playful|bright)\b/.test(vibeLower);
  const isCurious =
    /\b(curious|attentive|inquisitive)\b/.test(vibeLower);
  const isAnalytical =
    /\b(analytical|precise|meticulous|strategic|intellectual|focused|observant|knowledgeable)\b/.test(
      vibeLower,
    );
  const isWarm =
    /\b(warm|friendly|gentle|caring|welcoming|generous|kind|reassuring|sociable|conversational|familiar)\b/.test(
      vibeLower,
    );
  const isBriskRole =
    /\b(courier|driver|dispatcher|clerk|conductor|technician|repairer|mechanic|cook|supplier|supervisor)\b/.test(
      titleLower,
    ) && !isWarm;
  const isBoldTaster =
    /\b(food|cook|spice|documentary|market|street|creative|expressive|lively)\b/.test(
      `${titleLower} ${vibeLower}`,
    );

  let personalityId: CustomerPersonalityId;
  let archetype: CustomerArchetype;
  let temperament: CustomerTemperament;
  let sociability: CustomerSociability;
  let patience: 'low' | 'medium' | 'high';
  let expressiveness: CustomerExpressiveness;
  let humourStyle: CustomerHumourStyle;
  let conversationStyle: CustomerConversationStyle;
  let orderingHabit: CustomerOrderingHabit;
  let spendingTendency: CustomerSpendingTendency;
  let reviewTendency: CustomerReviewTendency;
  let entranceStyle: CustomerEntranceStyle;
  let tipMultiplier: number;

  if (isBriskRole && !isQuiet && rng() < 0.65) {
    personalityId = 'busy_commuter';
    archetype = 'impatient_worker';
    temperament = 'brisk';
    sociability = 'selective';
    patience = 'low';
    expressiveness = 'understated';
    humourStyle = rng() < 0.45 ? 'dry' : 'none';
    conversationStyle = 'concise';
    orderingHabit = 'quick_grab';
    spendingTendency = 'steady';
    reviewTendency = 'short_and_honest';
    entranceStyle = 'hurry';
    tipMultiplier = 1.04;
  } else if (isAnalytical && !isEnergetic && rng() < 0.72) {
    personalityId = 'detail_foodie';
    archetype = 'particular_critic';
    temperament = 'measured';
    sociability = isQuiet ? 'quiet' : 'selective';
    patience = rng() < 0.35 ? 'low' : 'medium';
    expressiveness = isQuiet ? 'understated' : 'balanced';
    humourStyle = rng() < 0.5 ? 'observational' : 'dry';
    conversationStyle = 'analytical';
    orderingHabit = 'particular_customizer';
    spendingTendency = 'generous_for_craft';
    reviewTendency = 'detailed_critic';
    entranceStyle = isQuiet ? 'quiet' : 'walk';
    tipMultiplier = 1.22;
  } else if (isBoldTaster && isEnergetic && rng() < 0.72) {
    personalityId = 'spice_enthusiast';
    archetype = 'enthusiastic_foodie';
    temperament = 'lively';
    sociability = 'gregarious';
    patience = 'medium';
    expressiveness = 'animated';
    humourStyle = 'playful';
    conversationStyle = 'banter';
    orderingHabit = 'adventurous_taster';
    spendingTendency = 'mood_driven';
    reviewTendency = 'warm_cheerleader';
    entranceStyle = 'bounce';
    tipMultiplier = 1.15;
  } else if (isCurious && rng() < 0.75) {
    personalityId = 'first_timer';
    archetype = 'curious_first_timer';
    temperament = 'earnest';
    sociability = 'conversational';
    patience = 'high';
    expressiveness = 'balanced';
    humourStyle = 'observational';
    conversationStyle = 'inquisitive';
    orderingHabit = 'seasonal_explorer';
    spendingTendency = rng() < 0.5 ? 'budget_conscious' : 'steady';
    reviewTendency = 'story_reviewer';
    entranceStyle = 'stroll';
    tipMultiplier = 1.02;
  } else if (isQuiet) {
    personalityId = 'regular';
    archetype = 'quiet_minimalist';
    temperament = 'reserved';
    sociability = 'quiet';
    patience = 'high';
    expressiveness = 'understated';
    humourStyle = rng() < 0.5 ? 'observational' : 'gentle';
    conversationStyle = 'concise';
    orderingHabit = 'loyal_usual';
    spendingTendency = 'steady';
    reviewTendency = 'rare_but_glowing';
    entranceStyle = 'quiet';
    tipMultiplier = 1.08;
  } else if (isWarm) {
    personalityId = rng() < 0.55 ? 'friendly' : 'regular';
    archetype = personalityId === 'friendly' ? 'friendly_regular' : 'neighborhood_bookseller';
    temperament = 'warm';
    sociability = /\b(sociable|conversational|expressive)\b/.test(vibeLower)
      ? 'gregarious'
      : 'conversational';
    patience = 'high';
    expressiveness = /\b(expressive|lively)\b/.test(vibeLower) ? 'expressive' : 'balanced';
    humourStyle = rng() < 0.6 ? 'gentle' : 'observational';
    conversationStyle = rng() < 0.5 ? 'storyteller' : 'encouraging';
    orderingHabit = rng() < 0.65 ? 'loyal_usual' : 'seasonal_explorer';
    spendingTendency = rng() < 0.45 ? 'generous_for_craft' : 'steady';
    reviewTendency = rng() < 0.5 ? 'story_reviewer' : 'warm_cheerleader';
    entranceStyle = rng() < 0.5 ? 'stroll' : 'walk';
    tipMultiplier = 1.12;
  } else {
    // Balanced everyday neighbourhood regular
    const roll = rng();
    personalityId =
      roll < 0.35
        ? 'regular'
        : roll < 0.6
          ? 'friendly'
          : roll < 0.8
            ? 'spice_enthusiast'
            : 'detail_foodie';
    archetype =
      personalityId === 'spice_enthusiast'
        ? 'humorous_local'
        : personalityId === 'detail_foodie'
          ? 'indecisive_creative'
          : 'friendly_regular';
    temperament = roll < 0.5 ? 'calm' : 'wry';
    sociability = roll < 0.5 ? 'selective' : 'conversational';
    patience = personalityId === 'detail_foodie' ? 'medium' : 'high';
    expressiveness = 'balanced';
    humourStyle = roll < 0.5 ? 'dry' : 'observational';
    conversationStyle = roll < 0.5 ? 'concise' : 'banter';
    orderingHabit = roll < 0.5 ? 'loyal_usual' : 'seasonal_explorer';
    spendingTendency = 'steady';
    reviewTendency = 'short_and_honest';
    entranceStyle = 'walk';
    tipMultiplier = 1.06;
  }

  // Ensure every batch of 10 covers varied gameplay archetypes naturally
  const behaviorTraits: CustomerBehaviorTraits = {
    accuracySensitivity:
      personalityId === 'detail_foodie'
        ? 1.16
        : personalityId === 'busy_commuter'
          ? 1.06
          : personalityId === 'spice_enthusiast'
            ? 1.04
            : 0.92,
    repeatVisitTendency:
      personalityId === 'regular'
        ? 1.26
        : personalityId === 'friendly'
          ? 1.22
          : personalityId === 'detail_foodie'
            ? 1.04
            : 1.14,
    dialogueExpressiveness:
      expressiveness === 'animated'
        ? 'vivid'
        : expressiveness === 'understated'
          ? personalityId === 'busy_commuter'
            ? 'terse'
            : 'concise'
          : 'warm',
    complexityAffinity:
      personalityId === 'detail_foodie'
        ? 1.24
        : personalityId === 'busy_commuter'
          ? 0.8
          : personalityId === 'spice_enthusiast'
            ? 1.14
            : 0.96,
    curiosityLevel:
      orderingHabit === 'adventurous_taster'
        ? 0.8
        : orderingHabit === 'seasonal_explorer'
          ? 0.68
          : orderingHabit === 'particular_customizer'
            ? 0.54
            : 0.36,
  };

  // Coherent food preferences seeded strictly from faceId (never demographic fields)
  const pieceChoices: readonly (4 | 5 | 6)[] =
    spendingTendency === 'budget_conscious' ? [4, 4, 5] : [4, 5, 6, 6];
  const preferredPieceCount =
    pieceChoices[Math.floor(rng() * pieceChoices.length)] ?? 6;

  const preferredSpice: 'mild' | 'medium' | 'spicy' =
    personalityId === 'spice_enthusiast'
      ? 'spicy'
      : personalityId === 'first_timer'
        ? rng() < 0.55
          ? 'mild'
          : 'medium'
        : rng() < 0.25
          ? 'mild'
          : rng() < 0.72
            ? 'medium'
            : 'spicy';

  const preferredTok: 'regular' | 'extra' =
    personalityId === 'spice_enthusiast' || rng() < 0.45 ? 'extra' : 'regular';
  const prefersOnion =
    personalityId === 'busy_commuter' ? rng() < 0.45 : rng() < 0.8;
  const prefersCilantro = rng() < 0.82;
  const preferredDish =
    orderingHabit === 'seasonal_explorer' || rng() < 0.48
      ? 'either'
      : rng() < 0.7
        ? 'classic_fuchka'
        : 'doi_fuchka';

  const spiceLabel =
    preferredSpice === 'spicy'
      ? 'Spicy'
      : preferredSpice === 'mild'
        ? 'Mild'
        : 'Medium';
  const tokLabel = preferredTok === 'extra' ? 'Extra Tok' : 'Regular Tok';

  const preferences: CustomerPreferenceProfile = {
    preferredPieceCount,
    preferredSpice,
    preferredTok,
    prefersOnion,
    prefersCilantro,
    preferredDish,
    likesBhajaMasala: rng() < 0.65,
    likesBlackSalt: rng() < 0.6,
    likesBoiledEgg: rng() < 0.48,
    likesMustardOil: preferredSpice !== 'mild' && rng() < 0.42,
    likesLime: rng() < 0.58,
    likesFreshMint: rng() < 0.52,
    likesKhejurGur: preferredSpice !== 'spicy' && rng() < 0.48,
    likesNagaChili: personalityId === 'spice_enthusiast' && rng() < 0.65,
    likesDoiFuchka: preferredDish !== 'classic_fuchka' || rng() < 0.45,
    preferredDoi: rng() < 0.4 ? 'extra' : 'regular',
    preferredChutney: rng() < 0.45 ? 'extra' : 'regular',
    likesSev: rng() < 0.65,
    likesCucumber: rng() < 0.5,
    favoriteLabel: `${preferredPieceCount}pc · ${spiceLabel} · ${tokLabel}`,
  };

  const individualPersonality: IndividualPersonalityProfile = {
    faceId: entry.faceId,
    roleTitle: roleCore,
    establishedVibe: entry.establishedVibe,
    temperament,
    sociability,
    patience,
    expressiveness,
    humourStyle,
    conversationStyle,
    orderingHabit,
    spendingTendency,
    reviewTendency,
  };

  // Player-facing display name uses user-approved alias if defined, otherwise exact canonical title.
  // Never invents random personal names.
  const displayName = entry.approvedAlias ?? entry.canonicalTitle;

  const voiceLines = buildCanonicalVoiceLines(roleCore, entry.establishedVibe, individualPersonality, entry.faceNumber);
  const waitingLines = buildCanonicalWaitingLines(roleCore, individualPersonality, entry.faceNumber);
  const readyLines = buildCanonicalReadyLines(roleCore, individualPersonality, entry.faceNumber);
  const reactions = buildCanonicalReactions(roleCore, individualPersonality, entry.faceNumber);

  const neighborhoodNote = `${entry.canonicalTitle} — ${entry.establishedVibe}.`;

  return {
    displayName,
    titleTag: roleCore,
    neighborhoodNote,
    archetype,
    personalityId,
    patienceLevel: patience,
    tipMultiplier,
    entranceStyle,
    behaviorTraits,
    preferences,
    individualPersonality,
    voiceLines,
    waitingLines,
    readyLines,
    reactions,
  };
}

function indefiniteArticle(phrase: string): 'a' | 'an' {
  return /^[aeiou]/i.test(phrase.trim()) ? 'an' : 'a';
}

function buildCanonicalVoiceLines(
  roleCore: string,
  _vibe: string,
  p: IndividualPersonalityProfile,
  faceNumber: number,
): CustomerVoiceLines {
  const roleLower = roleCore.toLowerCase();
  const aRole = `${indefiniteArticle(roleLower)} ${roleLower}`;
  const variant = faceNumber % 3;

  switch (p.conversationStyle) {
    case 'storyteller':
      return {
        firstVisitOpeners: [
          variant === 0
            ? `Good afternoon! Life as ${aRole} keeps me walking this street—finally stepping up to your counter.`
            : variant === 1
              ? `Hello there! Everyone along the block mentions your crisp shells—had to stop in between errands.`
              : `Lovely afternoon! Even as ${aRole}, I always make time to detour for fresh tamarind tok.`,
        ],
        returningHappyOpeners: [
          `Good to see you again! Still thinking about how crisp my last plate was.`,
          `Back again on my afternoon break—your counter always feels welcoming to ${aRole}.`,
        ],
        returningUsualOpeners: [
          `You already know my favourite plate—same order as before, please!`,
          `Back for my usual comfort order whenever your tok pot is ready.`,
        ],
        returningAfterMistakeOpeners: [
          `Hello again! No hard feelings about last time—ready to give today's batch a go.`,
        ],
        tryingNewOpeners: [
          `Feeling like mixing things up from my usual today—let me try:`,
        ],
        doiExcitedOpeners: [
          `Chilled Doi Fuchka sounds like a wonderful treat right now!`,
        ],
      };
    case 'analytical':
      return {
        firstVisitOpeners: [
          variant === 0
            ? `Good afternoon. As ${aRole}, I notice small craft details—let us see how your balance holds up:`
            : variant === 1
              ? `Hello. Heard good things about your shell crispness and seasoning precision:`
              : `Good day. Habit of ${aRole}—I like clear specifications, so here are mine:`,
        ],
        returningHappyOpeners: [
          `Last plate showed real discipline. Ready for today's order:`,
          `Clean tamarind balance last visit—glad to be back.`,
        ],
        returningUsualOpeners: [
          `My exact usual specification, please:`,
          `Returning for the benchmark plate you got right last time:`,
        ],
        returningAfterMistakeOpeners: [
          `Back for another test—please keep a close eye on the garnish ticket today:`,
        ],
        tryingNewOpeners: [
          `Evaluating a different flavour pairing from your menu today:`,
        ],
      };
    case 'concise':
      return {
        firstVisitOpeners: [
          variant === 0
            ? `Hello. Brief pause in my day as ${aRole}—here is my order:`
            : variant === 1
              ? `Good afternoon. Straightforward request, please:`
              : `Hi. Passing through the lane—just a tidy plate for ${aRole}, please:`,
        ],
        returningHappyOpeners: [
          `Back again. Last plate was cleanly made.`,
          `Good timing today—same standard as last visit, please.`,
        ],
        returningUsualOpeners: [
          `My usual plate, please.`,
          `Same order as last time.`,
        ],
        returningAfterMistakeOpeners: [
          `Back again. Let us double-check the order ticket today.`,
        ],
        tryingNewOpeners: [
          `Trying a small change from my usual today:`,
        ],
      };
    case 'inquisitive':
      return {
        firstVisitOpeners: [
          variant === 0
            ? `Hi! Walking past the lane as ${aRole}, the roasted spices pulled me right in!`
            : variant === 1
              ? `Hello! Everything at your counter looks freshly prepped—could I try this?`
              : `Afternoon! Always curious about neighbourhood kitchens—what do you think of this order?`,
        ],
        returningHappyOpeners: [
          `Hi again! I've been wondering all week what to try next from your counter.`,
          `Back again! Last visit really showed me what fresh tamarind tok can do.`,
        ],
        returningUsualOpeners: [
          `I think I officially have a favourite here—my usual, please!`,
        ],
        returningAfterMistakeOpeners: [
          `Hi again! Giving it another try today—hoping every note lands!`,
        ],
        tryingNewOpeners: [
          `Ooh, I'd love to explore something different on the menu today:`,
        ],
        doiExcitedOpeners: [
          `I've been curious to see how your chilled Doi Fuchka tastes!`,
        ],
      };
    case 'banter':
      return {
        firstVisitOpeners: [
          variant === 0
            ? `Hey there! Heard this counter has the sharpest crunch on the street—put it to the test!`
            : variant === 1
              ? `Afternoon! A busy day as ${aRole} calls for proper street-style fuchka.`
              : `Hi! Stopping by with a serious craving—here is what I'm after:`,
        ],
        returningHappyOpeners: [
          `Back for another round! Still talking about that last batch.`,
          `Couldn't walk past without stopping—last plate was way too good.`,
        ],
        returningUsualOpeners: [
          `You know the drill—hit me with my usual!`,
          `Same go-to plate before I overthink it!`,
        ],
        returningAfterMistakeOpeners: [
          `Redemption plate today—let's nail that crunch!`,
        ],
        tryingNewOpeners: [
          `Switching lanes today—let me try something bold:`,
        ],
        doiExcitedOpeners: [
          `Chilled sweet doi over crisp shells? Count me in!`,
        ],
      };
    case 'encouraging':
    default:
      return {
        firstVisitOpeners: [
          variant === 0
            ? `Hello! What a warm little counter—as ${aRole}, I'm so glad to finally stop in.`
            : variant === 1
              ? `Hi there! Always nice seeing the street lively—just the right afternoon for crisp fuchka.`
              : `Good afternoon! Everything smells freshly roasted—here is what I'd love:`,
        ],
        returningHappyOpeners: [
          `So good to be back! Your last plate really brightened my afternoon.`,
          `Always a treat swinging by your counter on my afternoon break!`,
        ],
        returningUsualOpeners: [
          `Back for my trusty favourite, whenever you're ready!`,
        ],
        returningAfterMistakeOpeners: [
          `Hi again! No worries about last time—I know today's batch will shine.`,
        ],
        tryingNewOpeners: [
          `Feeling like trying something fresh today:`,
        ],
        doiExcitedOpeners: [
          `Chilled Doi Fuchka sounds wonderfully refreshing right now!`,
        ],
      };
  }
}

function buildCanonicalWaitingLines(
  _roleCore: string,
  p: IndividualPersonalityProfile,
  faceNumber: number,
): readonly string[] {
  if (p.patience === 'low') {
    return [
      `Appreciate the brisk pace—I need to get back on schedule shortly.`,
      `No extra fuss needed—just crisp shells and exact toppings, please.`,
    ];
  }
  if (p.sociability === 'quiet') {
    return [
      `Take your time. Quietly enjoying the roasted spice aroma from here.`,
      `No rush at all—good craft deserves an unhurried minute.`,
    ];
  }
  return faceNumber % 2 === 0
    ? [
        `No rush! Nice to pause for a minute between afternoon errands.`,
        `Take your time—I can smell the fresh tamarind tok from right here.`,
      ]
    : [
        `Take all the time you need—I love watching the street from this counter.`,
        `Sounds great! Always enjoy seeing fresh shells crackled to order.`,
      ];
}

function buildCanonicalReadyLines(
  _roleCore: string,
  p: IndividualPersonalityProfile,
  faceNumber: number,
): readonly string[] {
  if (p.expressiveness === 'understated') {
    return [
      `Looks neatly plated. Slide it across whenever you're ready.`,
      `Ready on my end—thank you.`,
    ];
  }
  if (p.expressiveness === 'animated') {
    return [
      `Oh, that looks fantastic—hand it right over!`,
      `Now that's a proper afternoon treat—pass it here!`,
    ];
  }
  return faceNumber % 2 === 0
    ? [
        `That looks crisp and bright—right over here, please!`,
        `Wonderful timing! Slide it across whenever you're set.`,
      ]
    : [
        `Ooh, look at that colour—hand it right over!`,
        `Fresh off the prep bench—pass it right here, please!`,
      ];
}

function buildCanonicalReactions(
  _roleCore: string,
  p: IndividualPersonalityProfile,
  faceNumber: number,
): CustomerReactionPool {
  if (p.conversationStyle === 'analytical') {
    return {
      perfect: [
        `Balanced texture, clean acidity, exact garnish—genuinely well crafted.`,
        `Spot-on proportions from first shell to last. Fine kitchen work.`,
      ],
      good: [
        `Solid execution overall, though one small detail stood out: `,
        `Very close to exact—just noticed `,
      ],
      needsWork: [
        `Hmm, the served plate drifted from my specifications: `,
        `A few details were missed on this order—`,
      ],
    };
  }
  if (p.expressiveness === 'understated') {
    return {
      perfect: [
        `Really hit the spot. Quietly the best bite on this street.`,
        `Crisp, balanced, no notes. Well worth stopping in for.`,
      ],
      good: [
        `Pretty good overall. Just one small thing—`,
        `Nice crunch, though `,
      ],
      needsWork: [
        `Not quite what I asked for today—`,
        `Think our wires crossed a bit on this plate—`,
      ],
    };
  }
  return faceNumber % 2 === 0
    ? {
        perfect: [
          `That crunch and tangy tok together? Absolutely wonderful!`,
          `Every shell was fresh and bright—best afternoon break all week!`,
        ],
        good: [
          `Still super tasty! Just one tiny detail—`,
          `Really enjoyed it, though next time `,
        ],
        needsWork: [
          `Oh, I think a couple of toppings got mixed up—`,
          `Hmm, this plate feels a little different from what I ordered—`,
        ],
      }
    : {
        perfect: [
          `Spot-on spice, crisp shells, and bright tamarind—thank you so much!`,
          `You really have the touch—every single bite was terrific!`,
        ],
        good: [
          `Very enjoyable plate! Just one minor thing—`,
          `Almost my ideal plate, except `,
        ],
        needsWork: [
          `Wait, I think this order got crossed along the way—`,
          `Hmm, a few pieces didn't match what I requested—`,
        ],
      };
}
