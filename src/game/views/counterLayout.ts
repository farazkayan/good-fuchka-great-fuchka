import type { GameSeason } from '../day/seasonCalendar';

/** Layout and draw order of the dining room and the service counter in front of it. */

/** The room painting is shifted up so its floor continues behind the counter. */
export const ROOM_OFFSET_Y = -126;

export const COUNTER_WORKTOP_TOP_Y = 566;
export const COUNTER_WORKTOP_HEIGHT = 92;
export const COUNTER_FRONT_TOP_Y = 652;
export const COUNTER_FRONT_HEIGHT = 68;

export const COUNTER_WORKTOP_URL = '/assets/counter/counter_top_terrazzo.webp';
export const COUNTER_FRONT_URL = '/assets/counter/counter_front_teal.webp';

/** Garland along the counter front, hung just under the worktop edge. */
export const COUNTER_GARLAND_TOP_Y = 650;
export const COUNTER_GARLAND_HEIGHT = 78;

/** Centrepiece on the worktop, clear of the waiting plate and the spice caddy. */
export const COUNTER_CENTREPIECE = { x: 957, bottomY: 642, width: 230, height: 173 } as const;

export function getCounterDecorUrls(season: GameSeason): {
  readonly garland: string;
  readonly centrepiece: string;
} {
  return {
    garland: `/assets/counter/garland_${season}.webp`,
    centrepiece: `/assets/counter/decor_${season}.webp`,
  };
}

/** Customers stand at depth 20, between the room and the counter. */
export const ROOM_DEPTHS = {
  FALLBACK_WALL: 0.5,
  ROOM: 1,
  COUNTER_FRONT: 29.5,
  COUNTER_WORKTOP: 30,
  COUNTER_GARLAND: 30.5,
  COUNTER_RUNNER: 31,
  COUNTER_SHADOWS: 31.1,
  COUNTER_PROPS: 32,
  LOADING_COVER: 46,
} as const;
