import { DAY_CLOCK_CONFIG } from './dayClock';
import { GAME_SEASONS, getSeasonForDay, type GameSeason } from './seasonCalendar';
import type { DayPhase } from '../types';

/** Time-of-day slots of the painted seasonal dining-room backgrounds. */
export type RoomTimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export const ROOM_TIMES_OF_DAY: readonly RoomTimeOfDay[] = [
  'morning',
  'afternoon',
  'evening',
  'night',
];

export interface SeasonalRoomImage {
  readonly textureKey: string;
  readonly publicUrl: string;
}

export interface SeasonalRoomSelection {
  readonly season: GameSeason;
  readonly timeOfDay: RoomTimeOfDay;
  /** Changes exactly when the season or time slot changes. */
  readonly key: string;
  /** Images to try in order: exact match, same-season stand-in, then the default room. */
  readonly candidates: readonly SeasonalRoomImage[];
}

/** Clock minutes at which each slot begins. The shift itself starts at 12:00 PM. */
export const ROOM_TIME_START_MINUTES = {
  /** 1:00 PM. Before this the room keeps its fresh "just opened" morning light. */
  afternoon: 13 * 60,
  /** 5:00 PM. */
  evening: 17 * 60,
  /** 7:30 PM, matching the existing evening-hours cue. */
  night: DAY_CLOCK_CONFIG.EVENING_MINUTES,
} as const;

/**
 * Season/time combinations with real artwork. Spring Morning and Winter Morning were
 * not supplied; they use the same-season stand-in below until artwork is added here.
 */
const AVAILABLE_ROOMS: Readonly<Record<GameSeason, readonly RoomTimeOfDay[]>> = {
  spring: ['afternoon', 'evening', 'night'],
  summer: ['morning', 'afternoon', 'evening', 'night'],
  autumn: ['morning', 'afternoon', 'evening', 'night'],
  winter: ['afternoon', 'evening', 'night'],
};

/** Closest-looking slots to try, in order, when one is missing or fails to load. */
const STAND_IN_ORDER: Readonly<Record<RoomTimeOfDay, readonly RoomTimeOfDay[]>> = {
  morning: ['afternoon'],
  afternoon: ['morning'],
  evening: ['night'],
  night: ['evening'],
};

function toImage(name: string): SeasonalRoomImage {
  return {
    textureKey: `seasonal_room_${name}`,
    publicUrl: `/assets/restaurant/seasonal/${name}.webp`,
  };
}

export const DEFAULT_ROOM_IMAGE = toImage('default');

export function hasSeasonalRoomArt(
  season: GameSeason,
  timeOfDay: RoomTimeOfDay,
): boolean {
  return AVAILABLE_ROOMS[season].includes(timeOfDay);
}

export function getRoomTimeOfDay(
  clockMinutes: number,
  dayPhase: DayPhase = 'open',
): RoomTimeOfDay {
  if (dayPhase === 'opening') return 'morning';
  if (dayPhase === 'closing' || dayPhase === 'day_end') return 'night';
  if (clockMinutes >= ROOM_TIME_START_MINUTES.night) return 'night';
  if (clockMinutes >= ROOM_TIME_START_MINUTES.evening) return 'evening';
  if (clockMinutes >= ROOM_TIME_START_MINUTES.afternoon) return 'afternoon';
  return 'morning';
}

export function getSeasonalRoomSelection(
  season: GameSeason,
  timeOfDay: RoomTimeOfDay,
): SeasonalRoomSelection {
  const slots = [timeOfDay, ...STAND_IN_ORDER[timeOfDay]].filter((slot) =>
    hasSeasonalRoomArt(season, slot),
  );
  return {
    season,
    timeOfDay,
    key: `${season}_${timeOfDay}`,
    candidates: [
      ...slots.map((slot) => toImage(`${season}_${slot}`)),
      DEFAULT_ROOM_IMAGE,
    ],
  };
}

/** Purely derived from the saved day and clock, so a reload always shows the same room. */
export function resolveSeasonalRoom(
  dayNumber: number,
  clockMinutes: number,
  dayPhase: DayPhase = 'open',
): SeasonalRoomSelection {
  return getSeasonalRoomSelection(
    getSeasonForDay(dayNumber),
    getRoomTimeOfDay(clockMinutes, dayPhase),
  );
}

/** The slot that follows this one during a shift, used to load its image ahead of time. */
export function getUpcomingSeasonalRoom(
  selection: SeasonalRoomSelection,
): SeasonalRoomSelection | null {
  const next = ROOM_TIMES_OF_DAY[ROOM_TIMES_OF_DAY.indexOf(selection.timeOfDay) + 1];
  return next ? getSeasonalRoomSelection(selection.season, next) : null;
}

export function getAllSeasonalRoomUrls(): readonly string[] {
  return [
    DEFAULT_ROOM_IMAGE.publicUrl,
    ...GAME_SEASONS.flatMap((season) =>
      AVAILABLE_ROOMS[season].map((slot) => toImage(`${season}_${slot}`).publicUrl),
    ),
  ];
}
