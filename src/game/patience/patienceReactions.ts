import { getCustomerOrNull } from '../customers/customerRoster';
import type { OrderEvaluationTier } from '../prep/recipeEvaluator';
import type { PatienceTier } from './patienceConfig';

const WAITING_IMPATIENT_LINES: readonly string[] = [
  'Hey, just checking in—how are those fuchka coming along?',
  'Getting pretty hungry over here—hope it is almost ready!',
  "I've been waiting a little while now... almost done?",
  'Still waiting on my plate—any chance it is coming right out?',
];

const WAITING_VERY_IMPATIENT_LINES: readonly string[] = [
  'Hello? I really need to get going soon—is my plate ready?',
  "I've been standing here forever! Please hurry with my order!",
  'Running out of time here—I might have to leave in a second!',
];

const READY_IMPATIENT_LINES: readonly string[] = [
  'Oh good, finally! Hand that plate right over!',
  'About time! Slide it across, please!',
  'Phew, glad it is ready—pass it over quick!',
];

const MEDIUM_PATIENCE_DELIVERY_PREFIXES: readonly string[] = [
  "Finally! I've been looking forward to this—",
  'Worth the wait! ',
  'Whew, glad it is here—',
];

const LOW_PATIENCE_DELIVERY_LINES: readonly string[] = [
  'That took a while, but it looks delicious!',
  'A bit of a wait, though the crunch definitely makes up for it.',
  'Took longer than I hoped, still—spot-on flavor!',
  'Slow service today, huh? Good thing your fuchka are so tasty.',
];

const VERY_LOW_PATIENCE_DELIVERY_LINES: readonly string[] = [
  "I was starting to think you'd forgotten about me! At least it's delicious.",
  'Whew, just in the nick of time! Tasty plate, even after that long wait.',
  'Almost walked out the door—thank goodness these taste so good!',
];

const PERSONALITY_ABANDONMENT_LINES: Readonly<Record<string, readonly string[]>> = {
  busy_commuter: [
    "Way past my break—I can't wait another second. Gotta run!",
    'Sorry, I really have to get back to my schedule. Leaving without my plate!',
  ],
  detail_foodie: [
    'Good craft takes care, but punctuality matters too. I cannot wait any longer.',
    'Far too slow for my afternoon schedule. Perhaps another time.',
  ],
  regular: [
    'Waited too long today. I will try again another afternoon.',
    "Hate to step away, but I can't stay any longer. Goodbye.",
  ],
  friendly: [
    'Oh dear, my legs are getting tired from waiting—I had better head home.',
    'I hate to leave, friend, but I have waited far too long today.',
  ],
  spice_enthusiast: [
    'The optimal crunch window has officially passed—gotta head out!',
    "I've waited as long as I can! Catch you another day.",
  ],
  first_timer: [
    "Looks like you're swamped today—I'll come back to try your fuchka another time!",
    'Sorry, I waited as long as I could—maybe next afternoon!',
  ],
};

const GENERIC_ABANDONMENT_LINES: readonly string[] = [
  "I've been waiting way too long—sorry, I have to go!",
  "Looks like you're swamped today. I can't wait any longer!",
  "Sorry, I've run out of patience—maybe I'll try again another day.",
  "I really can't stay any longer. Catch you next time!",
];

function pickLine(lines: readonly string[], seed: number): string {
  const safe = Math.abs(Math.floor(seed));
  return lines[safe % lines.length] ?? lines[0]!;
}

/**
 * Returns counter waiting dialogue adapted to urgency when patience drops to <= 50%.
 */
export function getPatienceAwareWaitingDialogue(
  baseWaitingDialogue: string,
  tier: PatienceTier,
  orderId: number,
): string {
  if (tier === 'very_impatient') {
    return pickLine(WAITING_VERY_IMPATIENT_LINES, orderId);
  }
  if (tier === 'impatient') {
    return pickLine(WAITING_IMPATIENT_LINES, orderId);
  }
  return baseWaitingDialogue;
}

/**
 * Returns ready-to-serve dialogue adapted when patience is low.
 */
export function getPatienceAwareReadyDialogue(
  baseReadyDialogue: string,
  tier: PatienceTier,
  orderId: number,
): string {
  if (tier === 'impatient' || tier === 'very_impatient') {
    return pickLine(READY_IMPATIENT_LINES, orderId);
  }
  return baseReadyDialogue;
}

/**
 * Combines food-accuracy evaluation with service-patience tone without hiding quality issues.
 */
export function getPatienceAdjustedReactionDialogue(
  foodTier: OrderEvaluationTier,
  patienceTier: PatienceTier,
  baseReactionDialogue: string,
  orderId: number,
): string {
  // Quality problems ALWAYS stay clear regardless of patience
  if (foodTier === 'needs_work') {
    if (patienceTier === 'very_impatient' || patienceTier === 'impatient') {
      return `I waited all that time and ${baseReactionDialogue.charAt(0).toLowerCase()}${baseReactionDialogue.slice(1)}`;
    }
    return baseReactionDialogue;
  }

  if (foodTier === 'good') {
    if (patienceTier === 'very_impatient') {
      return `That was quite a wait, and ${baseReactionDialogue.charAt(0).toLowerCase()}${baseReactionDialogue.slice(1)}`;
    }
    return baseReactionDialogue;
  }

  // Accurate / perfect food: modulate enthusiasm by remaining patience
  if (patienceTier === 'happy') {
    return baseReactionDialogue;
  }
  if (patienceTier === 'waiting') {
    const prefix = pickLine(MEDIUM_PATIENCE_DELIVERY_PREFIXES, orderId);
    const trimmed = baseReactionDialogue.replace(/^(Finally!|Whoa,|Oh,|Ooh,)\s*/i, '');
    return `${prefix}${trimmed.charAt(0).toLowerCase()}${trimmed.slice(1)}`;
  }
  if (patienceTier === 'impatient') {
    return pickLine(LOW_PATIENCE_DELIVERY_LINES, orderId);
  }
  return pickLine(VERY_LOW_PATIENCE_DELIVERY_LINES, orderId);
}

/**
 * Authentic disappointed departure message when a customer reaches 0% patience and leaves.
 */
export function getAbandonmentDialogue(
  customerId: string,
  orderId: number,
): string {
  const character = getCustomerOrNull(customerId);
  const pool =
    (character
      ? PERSONALITY_ABANDONMENT_LINES[character.personalityId]
      : undefined) ?? GENERIC_ABANDONMENT_LINES;
  return pickLine(pool, orderId);
}
