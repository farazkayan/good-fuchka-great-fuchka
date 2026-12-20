/**
 * Single authoritative game calendar & season system for Good Fuchka, Great Fuchka.
 *
 * Derived deterministically from `dayNumber` so:
 *  - Every existing save automatically resolves its season with zero migration breakage.
 *  - Season remains strictly consistent across a customer's entire visit and across
 *    all UI surfaces (Counter, MyPad Neighbourhood, MyPad Reviews).
 *  - All 4 seasonal character outfits (spring, summer, autumn, winter) cycle naturally.
 */

export type GameSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export const GAME_SEASONS: readonly GameSeason[] = [
  'spring',
  'summer',
  'autumn',
  'winter',
] as const;

/** Number of in-game working days per season before transitioning to the next season. */
export const DAYS_PER_SEASON = 7;

export interface SeasonDisplayInfo {
  readonly id: GameSeason;
  readonly label: string;
  readonly shortLabel: string;
  readonly badgeColorHex: string;
  readonly badgeBgHex: string;
  readonly seasonalNote: string;
}

export const SEASON_DISPLAY_INFO: Readonly<Record<GameSeason, SeasonDisplayInfo>> = {
  spring: {
    id: 'spring',
    label: 'Spring',
    shortLabel: 'SPR',
    badgeColorHex: '#1F6B43',
    badgeBgHex: '#E5F5EA',
    seasonalNote: 'Mild breezes and fresh morning blooms along Maple Row.',
  },
  summer: {
    id: 'summer',
    label: 'Summer',
    shortLabel: 'SUM',
    badgeColorHex: '#9E5412',
    badgeBgHex: '#FFF0D6',
    seasonalNote: 'Bright sunlit afternoons and crisp chilled Doi Fuchka cravings.',
  },
  autumn: {
    id: 'autumn',
    label: 'Autumn',
    shortLabel: 'AUT',
    badgeColorHex: '#8E3A24',
    badgeBgHex: '#FBE8DF',
    seasonalNote: 'Golden light, warm cardigans, and rich roasted bhaja masala.',
  },
  winter: {
    id: 'winter',
    label: 'Winter',
    shortLabel: 'WIN',
    badgeColorHex: '#254C6E',
    badgeBgHex: '#E4F0FA',
    seasonalNote: 'Crisp scarves, warm coats, and sweet winter khejur gur tok.',
  },
} as const;

/**
 * Resolves the authoritative game season for a given 1-based working day number.
 * Days 1-7: spring, Days 8-14: summer, Days 15-21: autumn, Days 22-28: winter, repeating.
 */
export function getSeasonForDay(dayNumber: number): GameSeason {
  const safeDay = Math.max(1, Math.floor(Number.isFinite(dayNumber) ? dayNumber : 1));
  const seasonIndex = Math.floor((safeDay - 1) / DAYS_PER_SEASON) % GAME_SEASONS.length;
  return GAME_SEASONS[seasonIndex] ?? 'spring';
}

/**
 * Returns the 1-based day index within the current season (1..DAYS_PER_SEASON).
 */
export function getDayWithinSeason(dayNumber: number): number {
  const safeDay = Math.max(1, Math.floor(Number.isFinite(dayNumber) ? dayNumber : 1));
  return ((safeDay - 1) % DAYS_PER_SEASON) + 1;
}

export function getSeasonDisplayInfo(season: GameSeason): SeasonDisplayInfo {
  return SEASON_DISPLAY_INFO[season];
}
