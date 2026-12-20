import { getPlateDishType, type PlateState } from './prepState';
import type { FuchkaOrderSpec, SpicePreference } from './recipes';
import { resolveRecipeForOrderSpec } from './recipeCatalog';
import {
  calculateOrderMenuPrice,
  calculateOrderTip,
  inspectDeliveredMenuAddons,
  roundTaka,
} from '../day/economyConfig';
import { getCustomerOrNull } from '../customers/customerRoster';
import { getPersonalityProfile } from '../customers/customerPersonalities';
import type { CustomerVisitRecord } from '../customers/customerTypes';
import {
  PATIENCE_TIP_MULTIPLIERS,
  type PatienceTier,
} from '../patience/patienceConfig';
import { getPatienceAdjustedReactionDialogue } from '../patience/patienceReactions';

export type OrderEvaluationTier = 'perfect' | 'good' | 'needs_work';

export interface OrderEvaluationResult {
  readonly tier: OrderEvaluationTier;
  readonly accuracyPercent: number;
  readonly issues: readonly string[];
  readonly reactionDialogue: string;
  readonly customerExpression: 'happy' | 'explaining' | 'neutral';
  /** Gross billed menu price before refunds. */
  readonly salesAmount: number;
  /** Refund returned to customer if order was unsatisfied (0 for perfect/good). */
  readonly refundAmount: number;
  /** Net payment kept from sale (salesAmount - refundAmount). */
  readonly basePayment: number;
  readonly tipAmount: number;
  /** Net cash added to register (salesAmount - refundAmount + tipAmount). */
  readonly totalPayout: number;
  readonly satisfactionDelta: number;
  /** True when the order was served accurately while the customer was still in the happy patience band. */
  readonly isFastService?: boolean;
}

const PERFECT_COMPLIMENTS: readonly string[] = [
  'These are AMAZING! That tamarind pani is perfect!',
  "Exactly how I wanted them. I'll definitely be back!",
  'Finally, proper fuchka! Every shell has the best crunch!',
  'Oh, that crunch is perfection! Best fuchka in the neighborhood!',
  'Spot-on spice and tangy tok—thank you so much!',
];

const GOOD_REACTIONS: readonly string[] = [
  'Mmm, still pretty tasty! Just one small thing—',
  'Close to my favorite! Almost nailed it, though ',
  'Not bad at all! Next time just watch out because ',
];

const NEEDS_WORK_REACTIONS: readonly string[] = [
  "Hmm, this isn't really what I ordered—",
  "Oh dear, something feels off here—",
  "Wait a second, this plate isn't quite right—",
];

function expectedChiliLevel(spice: SpicePreference): 0 | 1 | 2 {
  switch (spice) {
    case 'mild':
      return 0;
    case 'medium':
      return 1;
    case 'spicy':
      return 2;
  }
}

function roundCurrency(value: number): number {
  return roundTaka(value);
}

export interface EvaluationShopModifiers {
  readonly fillingBonusPerPlate?: number;
  readonly tipBonusRatio?: number;
}

/**
 * Pure recipe evaluation comparing the player's assembled PlateState against
 * the active customer's FuchkaOrderSpec, returning character-authentic reaction,
 * satisfaction change, and transparent sales/tip/refund accounting.
 * Food accuracy is evaluated strictly independently of patience; patience modulates tip & service tone.
 */
export function evaluateFuchkaPlate(
  plate: PlateState,
  spec: FuchkaOrderSpec,
  _customerName: string,
  orderId = 1,
  customerId?: string,
  patienceTier: PatienceTier = 'happy',
  shopModifiers?: EvaluationShopModifiers,
  visitRecord?: CustomerVisitRecord,
): OrderEvaluationResult {
  const issues: string[] = [];
  let passedChecks = 0;
  let totalChecks = 0;

  const placedShells = plate.slots.filter((slot) => slot.stage !== 'empty');
  const filledShells = placedShells.filter((slot) => slot.stage === 'filled');
  const plateDish = getPlateDishType(plate);
  const isDoiOrder = spec.dish === 'doi_fuchka';

  if (isDoiOrder) {
    totalChecks = 8;

    // 1. Dish vessel identity (must be a Doi Fuchka platter, not Classic Fuchka)
    if (plate.hasPlate && plateDish === 'doi_fuchka') {
      passedChecks += 1;
    } else {
      issues.push('I ordered a Doi Fuchka platter, not Classic Fuchka');
    }

    // 2. Shell quantity
    if (plate.hasPlate && placedShells.length === spec.pieceCount) {
      passedChecks += 1;
    } else {
      issues.push(
        `I asked for ${spec.pieceCount} fuchka shells on the platter, not ${placedShells.length}`,
      );
    }

    // 3. All placed shells cracked and filled with Aloo & Chola
    if (placedShells.length > 0 && filledShells.length === placedShells.length) {
      passedChecks += 1;
    } else {
      const unfinished = placedShells.length - filledShells.length;
      issues.push(
        unfinished === 1
          ? 'one shell is missing the Aloo & Chola filling'
          : `${unfinished} shells weren't cracked and filled with Aloo & Chola`,
      );
    }

    // 4. Chilled Sweet Doi coating
    const targetDoi = spec.doiLevel === 'extra' ? 2 : 1;
    const actualDoi = plate.doiLevel ?? 0;
    if (actualDoi === targetDoi) {
      passedChecks += 1;
    } else if (actualDoi === 0) {
      issues.push('you forgot the chilled Sweet Doi over the shells');
    } else if (targetDoi === 2) {
      issues.push('I asked for extra generous Sweet Doi');
    } else {
      issues.push('this has extra Sweet Doi when I wanted a regular coat');
    }

    // 5. Thick Tamarind Chutney drizzle
    const targetChutney = spec.chutneyLevel === 'extra' ? 2 : 1;
    const actualChutney = plate.chutneyLevel ?? 0;
    if (actualChutney === targetChutney) {
      passedChecks += 1;
    } else if (actualChutney === 0) {
      issues.push('you forgot the glossy Tamarind Chutney drizzle');
    } else if (targetChutney === 2) {
      issues.push('I asked for extra Tamarind Chutney drizzle');
    } else {
      issues.push('there is extra chutney when I asked for a regular drizzle');
    }

    const toppings = plate.platterToppings ?? {};

    // 6. Red onion preference
    const hasOnion = Boolean(toppings.hasOnion);
    if (hasOnion === spec.includeOnion) {
      passedChecks += 1;
    } else if (spec.includeOnion) {
      issues.push('diced red onions are missing on the platter');
    } else {
      issues.push('there are red onions on here when I asked for none');
    }

    // 7. Fresh cilantro preference
    const hasCilantro = Boolean(toppings.hasCilantro);
    if (hasCilantro === spec.includeCilantro) {
      passedChecks += 1;
    } else if (spec.includeCilantro) {
      issues.push('fresh cilantro is missing on the platter');
    } else {
      issues.push('there is cilantro on here when I asked to skip it');
    }

    // 8. Green chili spice level
    const targetChili = expectedChiliLevel(spec.spiceLevel);
    const actualChili = toppings.chiliLevel ?? 0;
    if (actualChili === targetChili) {
      passedChecks += 1;
    } else {
      issues.push(`the spice level isn't ${spec.spiceLevel} like I asked`);
    }

    // 9–12. Optional Doi Fuchka toppings & seasonings (catch missing AND unrequested!)
    const platterChecks: readonly {
      readonly requested: boolean;
      readonly present: boolean;
      readonly missingMsg: string;
      readonly unrequestedMsg: string;
    }[] = [
      {
        requested: Boolean(spec.includeSev),
        present: Boolean(toppings.hasSev),
        missingMsg: 'the platter is missing crispy golden Crunchy Sev',
        unrequestedMsg: 'there is Crunchy Sev on here when I did not order it',
      },
      {
        requested: Boolean(spec.includeCucumber),
        present: Boolean(toppings.hasCucumber),
        missingMsg: 'the platter is missing crisp diced cucumber',
        unrequestedMsg: 'there is cucumber on here when I did not ask for it',
      },
      {
        requested: Boolean(spec.includeBhajaMasala),
        present: Boolean(toppings.hasBhajaMasala),
        missingMsg: 'the platter is missing roasted Bhaja Masala',
        unrequestedMsg: 'there is Bhaja Masala on here when I did not ask for it',
      },
      {
        requested: Boolean(spec.includeBlackSalt),
        present: Boolean(toppings.hasBlackSalt),
        missingMsg: 'the platter is missing a pinch of Bit Lobon',
        unrequestedMsg: 'there is Bit Lobon on here when I did not ask for it',
      },
    ];

    for (const check of platterChecks) {
      if (check.requested) {
        totalChecks += 1;
        if (check.present) {
          passedChecks += 1;
        } else {
          issues.push(check.missingMsg);
        }
      } else if (check.present) {
        totalChecks += 1;
        issues.push(check.unrequestedMsg);
      }
    }

    // Guard: liquid tok should never be served on Doi Fuchka
    if (plate.tokLevel > 0) {
      totalChecks += 1;
      issues.push('Doi Fuchka does not come with liquid tamarind tok');
    }
  } else {
    totalChecks = 6;

    // Dish mismatch check if player accidentally built a Doi Fuchka platter for a Classic order
    if (plateDish !== 'classic_fuchka') {
      totalChecks += 1;
      issues.push('I ordered Classic Fuchka with tamarind tok, not Doi Fuchka');
    }

    // 1. Shell quantity
    if (plate.hasPlate && placedShells.length === spec.pieceCount) {
      passedChecks += 1;
    } else {
      issues.push(
        `I asked for ${spec.pieceCount} fuchka shells, not ${placedShells.length}`,
      );
    }

    // 2. All placed shells cracked and filled with potato & chickpea masala
    if (placedShells.length > 0 && filledShells.length === placedShells.length) {
      passedChecks += 1;
    } else {
      const unfinished = placedShells.length - filledShells.length;
      issues.push(
        unfinished === 1
          ? 'one shell is missing the Aloo & Chola filling'
          : `${unfinished} shells weren't cracked and filled with Aloo & Chola`,
      );
    }

    // 3. Red onion preference
    const onionCount = filledShells.filter((slot) => slot.hasOnion).length;
    const onionMatches =
      filledShells.length > 0 &&
      (spec.includeOnion ? onionCount === filledShells.length : onionCount === 0);
    if (onionMatches) {
      passedChecks += 1;
    } else if (spec.includeOnion) {
      issues.push('some shells are missing diced red onions');
    } else {
      issues.push('there are red onions on here when I asked for none');
    }

    // 4. Fresh cilantro preference
    const cilantroCount = filledShells.filter((slot) => slot.hasCilantro).length;
    const cilantroMatches =
      filledShells.length > 0 &&
      (spec.includeCilantro
        ? cilantroCount === filledShells.length
        : cilantroCount === 0);
    if (cilantroMatches) {
      passedChecks += 1;
    } else if (spec.includeCilantro) {
      issues.push('fresh cilantro is missing on some shells');
    } else {
      issues.push('there is cilantro on here when I asked to skip it');
    }

    // 5. Spice level preference
    const targetChili = expectedChiliLevel(spec.spiceLevel);
    const spiceMatches =
      filledShells.length > 0 &&
      filledShells.every((slot) => slot.chiliLevel === targetChili);
    if (spiceMatches) {
      passedChecks += 1;
    } else {
      issues.push(`the spice level isn't ${spec.spiceLevel} like I asked`);
    }

    // 6. Tamarind tok preference
    const targetTok = spec.tokLevel === 'extra' ? 2 : 1;
    if (plate.tokLevel === targetTok) {
      passedChecks += 1;
    } else if (plate.tokLevel === 0) {
      issues.push('you forgot the tamarind tok in the center bowl');
    } else if (spec.tokLevel === 'extra') {
      issues.push('I asked for extra tangy tamarind tok');
    } else {
      issues.push('this has extra tok when I wanted regular');
    }

    // 7–11. Optional unlockable shell toppings & seasonings (catch both missing AND unrequested!)
    const shellChecks: readonly {
      readonly requested: boolean;
      readonly presentCount: number;
      readonly missingMsg: string;
      readonly unrequestedMsg: string;
    }[] = [
      {
        requested: Boolean(spec.includeBhajaMasala),
        presentCount: filledShells.filter((slot) => slot.hasBhajaMasala).length,
        missingMsg: 'some shells are missing the roasted Bhaja Masala',
        unrequestedMsg: 'there is Bhaja Masala on here when I did not ask for it',
      },
      {
        requested: Boolean(spec.includeBlackSalt),
        presentCount: filledShells.filter((slot) => slot.hasBlackSalt).length,
        missingMsg: 'some shells are missing a pinch of Bit Lobon',
        unrequestedMsg: 'there is Bit Lobon on here when I did not ask for it',
      },
      {
        requested: Boolean(spec.includeEgg),
        presentCount: filledShells.filter((slot) => slot.hasEgg).length,
        missingMsg: 'some shells are missing grated boiled egg',
        unrequestedMsg: 'there is grated boiled egg on here when I did not order it',
      },
      {
        requested: Boolean(spec.includeMustardOil),
        presentCount: filledShells.filter((slot) => slot.hasMustardOil).length,
        missingMsg: 'some shells are missing the raw mustard oil drizzle',
        unrequestedMsg: 'there is pungent mustard oil on here when I did not ask for it',
      },
      {
        requested: Boolean(spec.includeNagaChili),
        presentCount: filledShells.filter((slot) => slot.hasNagaChili).length,
        missingMsg: 'some shells are missing the Sylheti Naga chili heat',
        unrequestedMsg: 'whoa—there is fiery Naga chili on here when I did not ask for it',
      },
    ];

    for (const check of shellChecks) {
      if (check.requested) {
        totalChecks += 1;
        if (filledShells.length > 0 && check.presentCount === filledShells.length) {
          passedChecks += 1;
        } else {
          issues.push(check.missingMsg);
        }
      } else if (check.presentCount > 0) {
        totalChecks += 1;
        issues.push(check.unrequestedMsg);
      }
    }

    // 12–14. Optional unlockable tok infusions in the center katori
    const tokAdditions = plate.tokAdditions ?? {};
    const tokChecks: readonly {
      readonly requested: boolean;
      readonly present: boolean;
      readonly missingMsg: string;
      readonly unrequestedMsg: string;
    }[] = [
      {
        requested: Boolean(spec.includeLime),
        present: Boolean(tokAdditions.hasLime),
        missingMsg: 'the tamarind tok is missing a fresh lebu lime squeeze',
        unrequestedMsg: 'there is lime squeezed into the tok when I did not ask for it',
      },
      {
        requested: Boolean(spec.includeMint),
        present: Boolean(tokAdditions.hasMint),
        missingMsg: 'the tamarind tok is missing fresh pudina mint leaves',
        unrequestedMsg: 'there is mint in the tok when I did not ask for it',
      },
      {
        requested: Boolean(spec.includeKhejurGur),
        present: Boolean(tokAdditions.hasKhejurGur),
        missingMsg: 'the tamarind tok is missing sweet khejur gur date molasses',
        unrequestedMsg: 'the tok has sweet khejur gur when I asked for savory tok',
      },
    ];

    for (const check of tokChecks) {
      if (check.requested) {
        totalChecks += 1;
        if (plate.tokLevel >= 1 && check.present) {
          passedChecks += 1;
        } else {
          issues.push(check.missingMsg);
        }
      } else if (check.present) {
        totalChecks += 1;
        issues.push(check.unrequestedMsg);
      }
    }
  }

  const hasDishMismatch = plate.hasPlate && plateDish !== spec.dish;
  const rawAccuracy = Math.round((passedChecks / totalChecks) * 100);
  const accuracyPercent = hasDishMismatch ? Math.min(25, rawAccuracy) : rawAccuracy;
  const deliveredAddons = inspectDeliveredMenuAddons(plate, spec);
  const fillingCraftBonus =
    placedShells.length > 0 && filledShells.length === placedShells.length
      ? (shopModifiers?.fillingBonusPerPlate ?? 0)
      : 0;
  const basePrice = calculateOrderMenuPrice({
    spec,
    deliveredAddons,
    fillingCraftBonus,
  });
  const safeIdx = Math.max(0, orderId - 1);

  const character = customerId ? (getCustomerOrNull(customerId) ?? null) : null;
  const personality = character
    ? getPersonalityProfile(character.personalityId)
    : null;
  const tipMult = character ? character.tipMultiplier : 1;
  const tipUpgradeRatio = shopModifiers?.tipBonusRatio ?? 0;
  const patienceTipMult = PATIENCE_TIP_MULTIPLIERS[patienceTier] ?? 0;
  const perfectPool = character?.reactions.perfect ?? PERFECT_COMPLIMENTS;
  const goodPool = character?.reactions.good ?? GOOD_REACTIONS;
  const needsWorkPool = character?.reactions.needsWork ?? NEEDS_WORK_REACTIONS;
  const activeRecipe = resolveRecipeForOrderSpec(spec);

  if (issues.length === 0) {
    const isFastService = patienceTier === 'happy';
    const tipAmount = calculateOrderTip({
      tier: 'perfect',
      spec,
      menuPrice: basePrice,
      customerTipMultiplier: tipMult,
      fastServiceTipBonus: personality?.fastServiceTipBonus ?? 0,
      tipUpgradeRatio,
      patienceTier,
      patienceTipMultiplier: patienceTipMult,
    });

    let baseDialogue = perfectPool[safeIdx % perfectPool.length]!;
    if (activeRecipe.id === 'crunchy_doi_fuchka') {
      baseDialogue =
        'Oh, that chilled Sweet Doi with crispy golden sev and tangy chutney—heaven on a platter!';
    } else if (activeRecipe.id === 'cucumber_doi_fuchka') {
      baseDialogue =
        'So cool and refreshing! Crisp cucumber with chilled Sweet Doi is pure summer magic!';
    } else if (activeRecipe.id === 'spicy_doi_fuchka') {
      baseDialogue =
        'Velvety Sweet Doi cooling down that green-chili kick—my favourite sweet-spicy contrast!';
    } else if (activeRecipe.id === 'classic_doi_fuchka') {
      baseDialogue =
        'Silky chilled Sweet Doi and glossy tamarind chutney—your Doi Fuchka is unforgettable!';
    } else if (activeRecipe.id === 'naga_jhal_fuchka') {
      baseDialogue =
        'WHOA—that Sylheti Naga chili aroma and fire?! Pure perfection!';
    } else if (activeRecipe.id === 'aloo_egg_fuchka' && orderId % 2 === 0) {
      baseDialogue =
        'That fluffy grated boiled egg on top makes every bite pure Dhaka comfort!';
    } else if (activeRecipe.id === 'shorisha_fuchka' && orderId % 2 === 0) {
      baseDialogue =
        'Oh, that golden raw mustard oil kick—authentic old-town Shorisha Fuchka!';
    } else if (activeRecipe.id === 'lebu_tok_fuchka' && orderId % 2 === 0) {
      baseDialogue =
        'Bright fresh lebu lime in the tamarind tok—so zesty and crisp!';
    } else if (activeRecipe.id === 'pudina_tok_fuchka' && orderId % 2 === 0) {
      baseDialogue =
        'That cool pudina mint tok is unbelievably refreshing—thank you!';
    } else if (activeRecipe.id === 'mishti_tok_fuchka' && orderId % 2 === 0) {
      baseDialogue =
        'Velvety khejur gur with tangy tamarind?! Best sweet-tangy tok in town!';
    } else if (personality && isFastService) {
      if (personality.id === 'busy_commuter' && orderId % 2 === 0) {
        baseDialogue =
          'Fast AND accurate! You just saved my whole schedule—thank you!';
      } else if (
        personality.id === 'spice_enthusiast' &&
        spec.spiceLevel === 'spicy' &&
        orderId % 2 === 1
      ) {
        baseDialogue =
          'YES! Proper green-chili heat and bright tangy tok—you nailed my spice level!';
      } else if (
        personality.id === 'detail_foodie' &&
        (!spec.includeOnion || !spec.includeCilantro || spec.tokLevel === 'extra') &&
        orderId % 2 === 1
      ) {
        baseDialogue =
          'Every single customization was spot-on—now that is real kitchen precision!';
      }
    }

    // Honest visit-history contextual perfect reactions (never fabricated)
    if (visitRecord && visitRecord.visitCount >= 1 && visitRecord.lastTier === 'needs_work') {
      baseDialogue =
        'Much better than last time—now THAT is the crisp craft I came back for!';
    } else if (
      visitRecord &&
      visitRecord.perfectCount >= 2 &&
      activeRecipe.id === 'classic_fuchka' &&
      orderId % 3 === 0
    ) {
      baseDialogue =
        'Consistent every single visit—my favourite counter in the whole neighbourhood!';
    } else if (
      personality?.id === 'first_timer' &&
      (!visitRecord || visitRecord.visitCount === 0) &&
      activeRecipe.id === 'classic_fuchka'
    ) {
      baseDialogue =
        'Whoa—my very first fuchka plate and I am already hooked! Best crunch ever!';
    }

    const reactionDialogue = getPatienceAdjustedReactionDialogue(
      'perfect',
      patienceTier,
      baseDialogue,
      orderId,
    );
    const expression =
      patienceTier === 'very_impatient' ? 'explaining' : 'happy';
    const satisfactionDelta =
      patienceTier === 'very_impatient'
        ? 1
        : 4 + (personality?.perfectSatisfactionBonus ?? 0);

    return {
      tier: 'perfect',
      accuracyPercent: 100,
      issues: [],
      customerExpression: expression,
      reactionDialogue,
      salesAmount: basePrice,
      refundAmount: 0,
      basePayment: basePrice,
      tipAmount,
      totalPayout: roundCurrency(basePrice + tipAmount),
      satisfactionDelta,
      isFastService,
    };
  }

  const goodThreshold = Math.max(4, totalChecks - 2);
  if (!hasDishMismatch && passedChecks >= goodThreshold) {
    // Spice enthusiasts notice spice misses first; detail foodies notice precision/customisation misses first
    const spiceIssue =
      personality?.id === 'spice_enthusiast'
        ? issues.find((msg) => /spice|naga/i.test(msg))
        : undefined;
    const foodiePrecisionIssue =
      personality?.id === 'detail_foodie'
        ? issues.find((msg) =>
            /did not|asked for none|skip it|extra|masala|lobon|sev|cucumber/i.test(msg),
          )
        : undefined;
    const primaryIssue =
      spiceIssue ?? foodiePrecisionIssue ?? issues[0] ?? 'one tiny detail was off';
    const prefix = goodPool[safeIdx % goodPool.length]!;
    const tipAmount = calculateOrderTip({
      tier: 'good',
      spec,
      menuPrice: basePrice,
      customerTipMultiplier: tipMult,
      fastServiceTipBonus: 0,
      tipUpgradeRatio,
      patienceTier,
      patienceTipMultiplier: patienceTipMult,
    });
    const baseDialogue = `${prefix}${primaryIssue}.`;
    const reactionDialogue = getPatienceAdjustedReactionDialogue(
      'good',
      patienceTier,
      baseDialogue,
      orderId,
    );
    const satisfactionDelta = Math.min(
      -1,
      -4 + (personality?.minorMistakeSatisfactionAdjust ?? 0),
    );
    return {
      tier: 'good',
      accuracyPercent,
      issues,
      customerExpression: 'explaining',
      reactionDialogue,
      salesAmount: basePrice,
      refundAmount: 0,
      basePayment: basePrice,
      tipAmount,
      totalPayout: roundCurrency(basePrice + tipAmount),
      satisfactionDelta,
      isFastService: false,
    };
  }

  const topNote = issues[0] ?? 'several ingredients are missing';
  const prefix = needsWorkPool[safeIdx % needsWorkPool.length]!;
  const partialPayment = passedChecks >= 2 ? roundCurrency(basePrice * 0.5) : 0;
  const refundAmount = roundCurrency(basePrice - partialPayment);
  const baseDialogue = `${prefix}${topNote}.`;
  const reactionDialogue = getPatienceAdjustedReactionDialogue(
    'needs_work',
    patienceTier,
    baseDialogue,
    orderId,
  );
  return {
    tier: 'needs_work',
    accuracyPercent,
    issues,
    customerExpression: 'neutral',
    reactionDialogue,
    salesAmount: basePrice,
    refundAmount,
    basePayment: partialPayment,
    tipAmount: 0,
    totalPayout: partialPayment,
    satisfactionDelta: passedChecks >= 2 ? -12 : -18,
    isFastService: false,
  };
}
