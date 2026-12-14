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

const CHARACTER_ABANDONMENT_LINES: Readonly<Record<string, readonly string[]>> = {
  nabil: [
    'The optimal crunch window has officially expired! Logging this as a cold case... goodbye!',
    "I can't wait any longer—The Crunch Report is calling this one a mystery!",
  ],
  marcus: [
    "Way past my lunch break—I can't wait another second. Gotta run!",
    'Sorry, my meeting starts in two minutes. Have to leave without lunch!',
  ],
  julian: [
    'Punctuality is part of the craft. I cannot wait any longer—good day.',
    'Far too slow for my schedule. Perhaps another time.',
  ],
  kenji: [
    'Waited too long. Leaving now.',
    'Out of time. Goodbye.',
  ],
  eleanor: [
    'Oh dear, my legs are getting tired from waiting—I had better head home.',
    'I hate to leave, dear, but I have waited far too long today.',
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
  const pool = CHARACTER_ABANDONMENT_LINES[customerId] ?? GENERIC_ABANDONMENT_LINES;
  return pickLine(pool, orderId);
}
