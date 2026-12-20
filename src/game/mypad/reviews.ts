import type { CustomerPersonalityId } from '../customers/customerPersonalities';
import { getCustomerOrNull } from '../customers/customerRoster';
import type { CustomerVisitRecord } from '../customers/customerTypes';
import type { PatienceTier } from '../patience/patienceConfig';
import type { OrderEvaluationResult } from '../prep/recipeEvaluator';
import {
  resolveRecipeForOrderSpec,
  type FuchkaRecipeId,
} from '../prep/recipeCatalog';
import type { CustomerOrder } from '../types';
import type { CustomerReviewRecord } from './mypadTypes';

const PERSONALITY_PERFECT_COMMENTS: Readonly<
  Record<CustomerPersonalityId, readonly string[]>
> = {
  regular: [
    'My usual order came out crisp and tangy as ever—always feels like home here.',
    'Stopped by again and the crunch never misses. Best neighborhood fuchka counter!',
  ],
  first_timer: [
    'First time trying fuchka here and I am completely hooked! Crunchy, bright, and welcoming.',
    'So glad I gave this shop a try—friendly service and unforgettable tamarind tok!',
  ],
  busy_commuter: [
    'In and out in minutes with a crisp, accurate plate—life-saver on a tight lunch break!',
    'Quick service without cutting corners on flavor. Exactly what I needed!',
  ],
  detail_foodie: [
    'Every single garnish and spice detail matched my request to the letter. Rare craftsmanship.',
    'Balanced crunch, clean seasoning, and exact proportions—genuinely impressive kitchen discipline.',
  ],
  friendly: [
    'Warm counter, lovely aroma, and every shell had that fresh hollow crunch!',
    'Such a cheerful little shop—my fuchka plate was pure comfort from first bite to last.',
  ],
  spice_enthusiast: [
    'Proper green-chili kick paired with bright tangy tok! Finally a counter that respects real heat.',
    'Bold spice, crisp shells, and zesty tamarind—this plate woke up my whole afternoon!',
  ],
};

const GOOD_REVIEW_COMMENTS: readonly string[] = [
  'Tasty fuchka overall! Just one small detail was slightly off from my order.',
  'Really enjoyable crunch and cozy vibe—almost a full 5 stars!',
  'Good flavor and warm counter service, though a tiny tweak would make it perfect.',
  'Solid plate of fuchka; I will definitely swing by again soon.',
];

const SPECIALTY_RECIPE_PERFECT_COMMENTS: Readonly<
  Partial<Record<FuchkaRecipeId, readonly string[]>>
> = {
  aloo_egg_fuchka: [
    'That cloud of freshly grated boiled egg over crisp aloo-chola fuchka is pure Dhaka comfort!',
    'Hearty Dim Fuchka done right—fluffy grated egg on every single crisp shell.',
  ],
  shorisha_fuchka: [
    'That fragrant punch of raw Bengali mustard oil made the whole plate sing!',
    'Authentic old-town Shorisha Fuchka—sharp, aromatic mustard oil balanced with tangy tok.',
  ],
  lebu_tok_fuchka: [
    'Freshly squeezed Bengali lebu lime turned the tamarind tok electric and bright!',
    'Best Lebu Tok Fuchka on Maple Row—zesty citrus lifted every single bite.',
  ],
  pudina_tok_fuchka: [
    'Cool, fragrant pudina mint steeped into the tamarind tok—so crisp and refreshing!',
    'The Pudina Tok Fuchka tasted like a summer garden in a cup. Instant five stars!',
  ],
  mishti_tok_fuchka: [
    'Winter khejur gur swirled into tangy tamarind tok—sweet, sour, and utterly unforgettable!',
    'Velvety Mishti-Tok Fuchka hit that sweet-and-tangy spot I have been craving all week.',
  ],
  naga_jhal_fuchka: [
    'Glorious Sylheti Naga chili heat! Fragrant, fiery, and still balanced with crisp shells.',
    'Finally a counter that serves genuine Naga Jhal Fuchka—my eyes are watering with joy!',
  ],
  classic_doi_fuchka: [
    'Chilled creamy mishti doi paired with glossy tamarind chutney over crisp shells—absolute Dhaka magic!',
    'That platter of Doi Fuchka was silky, tangy, and stayed crisp right to the very last bite.',
  ],
  crunchy_doi_fuchka: [
    'The golden sev shower over chilled sweet yogurt and tamarind chutney gave every bite an unforgettable crunch!',
    'Crunchy Doi Fuchka is my new obsession—velvety doi, sweet-tangy chutney, and crackling sev!',
  ],
  cucumber_doi_fuchka: [
    'Cool, crisp diced cucumber over sweet doi and tangy chutney—so bright and refreshing on a warm afternoon!',
    'The Cucumber Doi Fuchka tasted light, fresh, and wonderfully balanced from corner to corner.',
  ],
  spicy_doi_fuchka: [
    'Cool sweet doi meeting double green chili heat and tamarind chutney—sweet, cool, and fiery all at once!',
    'Spicy Doi Fuchka hit every single note: chilled yogurt, sharp green chilies, and rich chutney ribbons.',
  ],
};

const DOI_GOOD_REVIEW_COMMENTS: readonly string[] = [
  'Lovely creamy Doi Fuchka platter! Just one tiny topping detail was slightly off.',
  'Great chilled sweet yogurt and crisp shells—almost a full 5-star Doi Fuchka platter!',
];

const DOI_NEEDS_WORK_REVIEW_COMMENTS: readonly string[] = [
  'My Doi Fuchka platter missed a couple of key toppings—hoping next platter is spot-on!',
  'Love that you added Doi Fuchka to the menu, though please double-check the platter ticket.',
];

const NEEDS_WORK_REVIEW_COMMENTS: readonly string[] = [
  'The order did not quite match what I asked for—hoping next visit is sharper.',
  'Love the cozy shop, but my fuchka plate missed a few things I requested.',
  'A bit rough around the edges today; please double-check the order ticket!',
];

export function computeReviewStars(
  evaluation: OrderEvaluationResult,
  patienceTier: PatienceTier,
): 1 | 2 | 3 | 4 | 5 {
  if (evaluation.tier === 'perfect') {
    return patienceTier === 'very_impatient' ? 4 : 5;
  }
  if (evaluation.tier === 'good') {
    return patienceTier === 'impatient' || patienceTier === 'very_impatient'
      ? 3
      : 4;
  }
  return evaluation.accuracyPercent >= 40 ? 2 : 1;
}

export function createCustomerReviewRecord(params: {
  readonly dayNumber: number;
  readonly order: CustomerOrder;
  readonly evaluation: OrderEvaluationResult;
  readonly patienceTier: PatienceTier;
  /** Optional customer visit record BEFORE this visit completed, for strictly honest history mentions. */
  readonly priorVisitRecord?: CustomerVisitRecord;
}): CustomerReviewRecord {
  const { dayNumber, order, evaluation, patienceTier, priorVisitRecord } = params;
  const stars = computeReviewStars(evaluation, patienceTier);
  const customerDef = getCustomerOrNull(order.customerId);
  const personalityId = order.personalityId ?? customerDef?.personalityId ?? 'friendly';
  const individual = customerDef?.individualPersonality;

  const recipe = resolveRecipeForOrderSpec(order.spec);
  const specialtyPool =
    evaluation.tier === 'perfect'
      ? SPECIALTY_RECIPE_PERFECT_COMMENTS[recipe.id]
      : undefined;

  const isDoiOrder = order.spec.dish === 'doi_fuchka';
  const pool =
    evaluation.tier === 'perfect'
      ? specialtyPool ?? PERSONALITY_PERFECT_COMMENTS[personalityId]
      : evaluation.tier === 'good'
        ? isDoiOrder
          ? DOI_GOOD_REVIEW_COMMENTS
          : GOOD_REVIEW_COMMENTS
        : isDoiOrder
          ? DOI_NEEDS_WORK_REVIEW_COMMENTS
          : NEEDS_WORK_REVIEW_COMMENTS;

  const idx = Math.abs(dayNumber * 7 + order.id * 3) % pool.length;
  const baseComment = pool[idx] ?? pool[0]!;
  let comment = baseComment;

  if (evaluation.tier === 'perfect') {
    if (
      priorVisitRecord &&
      priorVisitRecord.visitCount >= 1 &&
      priorVisitRecord.lastTier === 'needs_work'
    ) {
      comment = `${baseComment} (Huge turnaround from my last visit—thank you!)`;
    } else if (
      priorVisitRecord &&
      priorVisitRecord.visitCount >= 2 &&
      priorVisitRecord.perfectCount >= 2 &&
      (dayNumber + order.id) % 2 === 0
    ) {
      const visitNumber = priorVisitRecord.visitCount + 1;
      comment = `Visit #${visitNumber} and still spot-on! ${baseComment}`;
    } else if (
      patienceTier === 'impatient' ||
      patienceTier === 'very_impatient'
    ) {
      comment = `${baseComment} (Wait was a little long, though worth it.)`;
    } else if (
      evaluation.isFastService &&
      personalityId === 'busy_commuter' &&
      specialtyPool
    ) {
      comment = `${baseComment} (Served in record time too!)`;
    } else if (individual?.reviewTendency === 'detailed_critic') {
      comment = `${baseComment} — Noted as a ${individual.roleTitle.toLowerCase()}: shell crispness and balance held up cleanly.`;
    } else if (individual?.reviewTendency === 'story_reviewer') {
      comment = `${baseComment} Stopped by after ${individual.roleTitle.toLowerCase()} work and left smiling.`;
    } else if (individual?.reviewTendency === 'rare_but_glowing') {
      comment = `I rarely leave reviews, so take this seriously: ${baseComment}`;
    }
  } else if (evaluation.issues[0]) {
    comment = `${baseComment} (${evaluation.issues[0]}.)`;
  }

  return {
    id: `rev_d${dayNumber}_o${order.id}`,
    dayNumber,
    orderId: order.id,
    customerId: order.customerId,
    customerName: order.customerName,
    customerTag: order.customerTag,
    orderSummary: order.summary,
    tier: evaluation.tier,
    accuracyPercent: evaluation.accuracyPercent,
    stars,
    comment,
  };
}

export interface ReviewAggregateSummary {
  readonly totalReviews: number;
  readonly averageRating: number;
  readonly distribution: Readonly<Record<1 | 2 | 3 | 4 | 5, number>>;
}

export function calculateReviewSummary(
  reviews: readonly CustomerReviewRecord[],
): ReviewAggregateSummary {
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  let sum = 0;
  for (const rev of reviews) {
    distribution[rev.stars] += 1;
    sum += rev.stars;
  }
  const averageRating =
    reviews.length > 0 ? Math.round((sum / reviews.length) * 10) / 10 : 0;

  return {
    totalReviews: reviews.length,
    averageRating,
    distribution,
  };
}
