import { getSeasonForDay, type GameSeason } from '../day/seasonCalendar';

export type ExteriorTimeOfDay =
  | 'midday'
  | 'golden_hour'
  | 'blue_hour'
  | 'night';

export interface ExteriorBackdropSelection {
  readonly season: GameSeason;
  readonly timeOfDay: ExteriorTimeOfDay;
  readonly textureKey: string;
  readonly publicUrl: string;
}

const EXTERIOR_ASSET_MAP: Readonly<
  Record<GameSeason, Readonly<Record<ExteriorTimeOfDay, string>>>
> = {
  spring: {
    midday:
      '/assets/environment/exteriors/spring/world_spring_midday.png_64339ac8.jpg',
    golden_hour:
      '/assets/environment/exteriors/spring/world_spring_golden_hour.png_d33d7706.jpg',
    blue_hour:
      '/assets/environment/exteriors/spring/world_spring_blue_hour.png_bd5b4214.jpg',
    night:
      '/assets/environment/exteriors/spring/world_spring_night.png_9bfa9cdb.jpg',
  },
  summer: {
    midday:
      '/assets/environment/exteriors/summer/world_summer_midday.png_63420cd4.jpg',
    golden_hour:
      '/assets/environment/exteriors/summer/world_summer_golden_hour.png_0108dbb4.jpg',
    blue_hour:
      '/assets/environment/exteriors/summer/world_summer_blue_hour.png_97ff2ce4.jpg',
    night:
      '/assets/environment/exteriors/summer/world_summer_night.png_3cb8bec3.jpg',
  },
  autumn: {
    midday:
      '/assets/environment/exteriors/autumn/world_autumn_midday.png_21f1ea80.jpg',
    golden_hour:
      '/assets/environment/exteriors/autumn/world_autumn_golden_hour.png_e2dfa1cb.jpg',
    blue_hour:
      '/assets/environment/exteriors/autumn/world_autumn_blue_hour.png_438ed92f.jpg',
    night:
      '/assets/environment/exteriors/autumn/world_autumn_night.png_0acadcc1.jpg',
  },
  winter: {
    midday:
      '/assets/environment/exteriors/winter/world_winter_midday.png_731ff354.jpg',
    golden_hour:
      '/assets/environment/exteriors/winter/world_winter_golden_hour.png_e582b007.jpg',
    blue_hour:
      '/assets/environment/exteriors/winter/world_winter_blue_hour.png_d1b52d76.jpg',
    night:
      '/assets/environment/exteriors/winter/world_winter_night.png_c6845c61.jpg',
  },
};

/**
 * Resolves time-of-day exterior plate from the in-game shift clock (minutes since midnight).
 * Normal shift runs 11:00 AM (660) -> 9:00 PM (1260), or later with extended shift upgrades.
 */
export function getExteriorTimeOfDay(
  clockMinutes: number,
  isAfterHours = false,
): ExteriorTimeOfDay {
  if (isAfterHours || clockMinutes >= 1215) {
    return 'night';
  }
  if (clockMinutes >= 1110) {
    // 6:30 PM -> 8:15 PM
    return 'blue_hour';
  }
  if (clockMinutes >= 960) {
    // 4:00 PM -> 6:30 PM
    return 'golden_hour';
  }
  return 'midday';
}

export function resolveExteriorBackdrop(
  dayNumber: number,
  clockMinutes: number,
  isAfterHours = false,
): ExteriorBackdropSelection {
  const season = getSeasonForDay(dayNumber);
  const timeOfDay = getExteriorTimeOfDay(clockMinutes, isAfterHours);
  return {
    season,
    timeOfDay,
    textureKey: `maple_row_exterior_${season}_${timeOfDay}`,
    publicUrl: EXTERIOR_ASSET_MAP[season][timeOfDay],
  };
}

export function getAllExteriorBackdropUrls(): readonly string[] {
  const urls: string[] = [];
  for (const season of Object.values(EXTERIOR_ASSET_MAP)) {
    for (const url of Object.values(season)) {
      urls.push(url);
    }
  }
  return urls;
}
