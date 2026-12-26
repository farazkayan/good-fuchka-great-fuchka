/** Layout and draw order of the dining room and the service counter in front of it. */

/** The room painting is shifted up so its floor continues behind the counter. */
export const ROOM_OFFSET_Y = -126;

export const COUNTER_WORKTOP_TOP_Y = 566;
export const COUNTER_WORKTOP_HEIGHT = 104;
export const COUNTER_CABINET_TOP_Y = 652;
export const COUNTER_CABINET_HEIGHT = 68;

export const COUNTER_WORKTOP_URL = '/assets/counter/counter_worktop_strip.webp';
export const COUNTER_CABINET_PANEL_URL = '/assets/counter/counter_cabinet_panel.webp';

/** Customers stand at depth 20, between the room and the counter. */
export const ROOM_DEPTHS = {
  FALLBACK_WALL: 0.5,
  ROOM: 1,
  COUNTER_CABINET: 29.5,
  COUNTER_WORKTOP: 30,
  COUNTER_RUNNER: 31,
  COUNTER_SHADOWS: 31.1,
  COUNTER_PROPS: 32,
  LOADING_COVER: 46,
} as const;
