export interface UserSettings {
  readonly soundEnabled: boolean;
  readonly masterVolume: number;
  readonly musicVolume: number;
  readonly sfxVolume: number;
  readonly muted: boolean;
  readonly tutorialHints: boolean;
  readonly confirmEarlyClose: boolean;
  readonly reducedMotion: boolean;
  readonly readableText: boolean;
}

export const SETTINGS_STORAGE_KEY = 'gfgf_user_settings_v1';

export function createDefaultUserSettings(): UserSettings {
  return {
    soundEnabled: true,
    masterVolume: 0.85,
    musicVolume: 0.5,
    sfxVolume: 0.85,
    muted: false,
    tutorialHints: true,
    confirmEarlyClose: true,
    reducedMotion: false,
    readableText: false,
  };
}

function clampUnit(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
}

export function sanitizeUserSettings(raw: unknown): UserSettings {
  const defaults = createDefaultUserSettings();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const obj = raw as Partial<UserSettings>;
  const muted =
    typeof obj.muted === 'boolean'
      ? obj.muted
      : typeof obj.soundEnabled === 'boolean'
        ? !obj.soundEnabled
        : defaults.muted;
  return {
    soundEnabled: !muted,
    masterVolume: clampUnit(obj.masterVolume, defaults.masterVolume),
    musicVolume: clampUnit(obj.musicVolume, defaults.musicVolume),
    sfxVolume: clampUnit(obj.sfxVolume, defaults.sfxVolume),
    muted,
    tutorialHints:
      typeof obj.tutorialHints === 'boolean'
        ? obj.tutorialHints
        : defaults.tutorialHints,
    confirmEarlyClose:
      typeof obj.confirmEarlyClose === 'boolean'
        ? obj.confirmEarlyClose
        : defaults.confirmEarlyClose,
    reducedMotion:
      typeof obj.reducedMotion === 'boolean'
        ? obj.reducedMotion
        : defaults.reducedMotion,
    readableText:
      typeof obj.readableText === 'boolean'
        ? obj.readableText
        : defaults.readableText,
  };
}

export function getEffectiveMusicGain(settings: UserSettings): number {
  if (settings.muted || !settings.soundEnabled) {
    return 0;
  }
  return Math.round(settings.masterVolume * settings.musicVolume * 1000) / 1000;
}

export function getEffectiveSfxGain(settings: UserSettings): number {
  if (settings.muted || !settings.soundEnabled) {
    return 0;
  }
  return Math.round(settings.masterVolume * settings.sfxVolume * 1000) / 1000;
}

export function loadStandaloneSettings(): UserSettings {
  if (typeof window === 'undefined') {
    return createDefaultUserSettings();
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return createDefaultUserSettings();
    }
    return sanitizeUserSettings(JSON.parse(raw));
  } catch {
    return createDefaultUserSettings();
  }
}

export function saveStandaloneSettings(settings: UserSettings): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify(sanitizeUserSettings(settings)),
    );
    return true;
  } catch {
    return false;
  }
}
