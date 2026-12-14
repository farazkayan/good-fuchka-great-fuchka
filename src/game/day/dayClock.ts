/**
 * Configurable working-day clock for Good Fuchka, Great Fuchka.
 * Standard restaurant shift runs from 12:00 PM (720) to 9:00 PM (1260).
 */
export const DAY_CLOCK_CONFIG = {
  /** 12:00 PM in minutes since midnight. */
  OPEN_MINUTES: 12 * 60,
  /** 9:00 PM in minutes since midnight. */
  CLOSE_MINUTES: 21 * 60,
  /** 7:30 PM — dusk lighting / evening cue starts. */
  EVENING_MINUTES: 19 * 60 + 30,
  /**
   * Accelerated in-game minutes elapsed per real second during active service.
   * 540 shift minutes / 3.6 min/sec = 150 seconds (~2.5 minutes) per cozy day.
   */
  MINUTES_PER_REAL_SECOND: 3.6,
  /** Display rounding step in minutes (shows crisp 12:00 PM, 12:15 PM, ..., 9:00 PM). */
  DISPLAY_STEP_MINUTES: 15,
} as const;

export const SHIFT_TOTAL_MINUTES =
  DAY_CLOCK_CONFIG.CLOSE_MINUTES - DAY_CLOCK_CONFIG.OPEN_MINUTES;

export function getEffectiveCloseMinutes(extraCloseMinutes = 0): number {
  const safeExtra = Math.max(0, Math.min(240, Math.round(extraCloseMinutes)));
  return DAY_CLOCK_CONFIG.CLOSE_MINUTES + safeExtra;
}

export function advanceDayClock(
  currentMinutes: number,
  deltaMs: number,
  speedMultiplier = 1,
  extraCloseMinutes = 0,
): number {
  if (deltaMs <= 0 || speedMultiplier <= 0) {
    return clampShiftMinutes(currentMinutes, extraCloseMinutes);
  }
  const safeDeltaSec = Math.min(deltaMs / 1000, 0.25);
  const next =
    currentMinutes +
    safeDeltaSec * DAY_CLOCK_CONFIG.MINUTES_PER_REAL_SECOND * speedMultiplier;
  return clampShiftMinutes(next, extraCloseMinutes);
}

export function clampShiftMinutes(
  minutes: number,
  extraCloseMinutes = 0,
): number {
  return Math.max(
    DAY_CLOCK_CONFIG.OPEN_MINUTES,
    Math.min(getEffectiveCloseMinutes(extraCloseMinutes), minutes),
  );
}

export function isClosingTime(
  clockMinutes: number,
  extraCloseMinutes = 0,
): boolean {
  return clockMinutes >= getEffectiveCloseMinutes(extraCloseMinutes);
}

export function isEveningHours(clockMinutes: number): boolean {
  return clockMinutes >= DAY_CLOCK_CONFIG.EVENING_MINUTES;
}

export function getDayProgressRatio(
  clockMinutes: number,
  extraCloseMinutes = 0,
): number {
  const closeMinutes = getEffectiveCloseMinutes(extraCloseMinutes);
  const totalMinutes = Math.max(1, closeMinutes - DAY_CLOCK_CONFIG.OPEN_MINUTES);
  const clamped = clampShiftMinutes(clockMinutes, extraCloseMinutes);
  return (clamped - DAY_CLOCK_CONFIG.OPEN_MINUTES) / totalMinutes;
}

export function formatClockMinutes(
  clockMinutes: number,
  stepMinutes: number = DAY_CLOCK_CONFIG.DISPLAY_STEP_MINUTES,
  extraCloseMinutes = 0,
): string {
  const closeMinutes = getEffectiveCloseMinutes(extraCloseMinutes);
  const clamped = clampShiftMinutes(clockMinutes, extraCloseMinutes);
  const rounded =
    clamped >= closeMinutes
      ? closeMinutes
      : Math.floor(clamped / stepMinutes) * stepMinutes;
  const hours24 = Math.floor(rounded / 60) % 24;
  const minutes = rounded % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, '0')} ${period}`;
}

export function getShiftHoursLabel(extraCloseMinutes = 0): string {
  const closeMinutes = getEffectiveCloseMinutes(extraCloseMinutes);
  return `${formatClockMinutes(DAY_CLOCK_CONFIG.OPEN_MINUTES, 1, extraCloseMinutes)} – ${formatClockMinutes(closeMinutes, 1, extraCloseMinutes)}`;
}
