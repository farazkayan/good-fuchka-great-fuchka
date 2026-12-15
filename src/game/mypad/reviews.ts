import type { CustomerPersonalityId } from '../customers/customerPersonalities';
import { getCustomerById } from '../customers/customerRoster';
import type { PatienceTier } from '../patience/patienceConfig';
import type { OrderEvaluationResult } from '../prep/recipeEvaluator';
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
}): CustomerReviewRecord {
  const { dayNumber, order, evaluation, patienceTier } = params;
  const stars = computeReviewStars(evaluation, patienceTier);
  const personalityId =
    order.personalityId ?? getCustomerById(order.customerId).personalityId;

  const pool =
    evaluation.tier === 'perfect'
      ? PERSONALITY_PERFECT_COMMENTS[personalityId]
      : evaluation.tier === 'good'
        ? GOOD_REVIEW_COMMENTS
        : NEEDS_WORK_REVIEW_COMMENTS;

  const idx = Math.abs(dayNumber * 7 + order.id * 3) % pool.length;
  const baseComment = pool[idx] ?? pool[0]!;
  let comment = baseComment;

  if (evaluation.tier !== 'perfect' && evaluation.issues[0]) {
    comment = `${baseComment} (${evaluation.issues[0]}.)`;
  } else if (
    evaluation.tier === 'perfect' &&
    (patienceTier === 'impatient' || patienceTier === 'very_impatient')
  ) {
    comment = `${baseComment} (Wait was a little long, though worth it.)`;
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
