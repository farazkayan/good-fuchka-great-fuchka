export interface LoadableAssetRef {
  readonly key: string;
  readonly path: string;
  readonly essential?: boolean;
}

export interface FailedAssetRecord {
  readonly key: string;
  readonly path: string;
  readonly fileType: string;
}

export type LoadingPhase = 'loading' | 'error' | 'ready';

export interface LoadingSessionState {
  readonly phase: LoadingPhase;
  readonly attempt: number;
  readonly queuedCount: number;
  readonly loadedKeys: readonly string[];
  readonly failedAssets: readonly FailedAssetRecord[];
  readonly progress: number;
  readonly messageIndex: number;
}

export const LOADING_FLAVOR_MESSAGES: readonly string[] = [
  'Preparing the tamarind pani...',
  'Making sure the shells are crispy...',
  'Setting the café tables...',
  "Checking today's fresh ingredients...",
  'Getting the kitchen ready...',
  'Warming up the spice jars...',
];

/**
 * Returns only assets not already present in Phaser's texture cache so cached
 * textures and retries never trigger duplicate network downloads.
 */
export function filterUnloadedAssets<T extends LoadableAssetRef>(
  manifest: readonly T[],
  hasTexture: (key: string) => boolean,
): T[] {
  return manifest.filter((entry) => !hasTexture(entry.key));
}

export function areAssetsLoaded(
  manifest: readonly LoadableAssetRef[],
  hasTexture: (key: string) => boolean,
): boolean {
  return filterUnloadedAssets(manifest, hasTexture).length === 0;
}

export function clampProgress(raw: number): number {
  if (!Number.isFinite(raw)) {
    return 0;
  }
  if (raw <= 0) {
    return 0;
  }
  if (raw >= 1) {
    return 1;
  }
  return raw;
}

export function formatProgressPercent(progress: number): string {
  return `${Math.round(clampProgress(progress) * 100)}%`;
}

export function createLoadingSession(
  queuedCount: number,
  attempt = 1,
): LoadingSessionState {
  const safeQueued = Math.max(0, Math.floor(queuedCount));
  return {
    phase: safeQueued === 0 ? 'ready' : 'loading',
    attempt,
    queuedCount: safeQueued,
    loadedKeys: [],
    failedAssets: [],
    progress: safeQueued === 0 ? 1 : 0,
    messageIndex: 0,
  };
}

export function recordLoaderProgress(
  state: LoadingSessionState,
  rawProgress: number,
): LoadingSessionState {
  if (state.phase !== 'loading') {
    return state;
  }
  return {
    ...state,
    progress: clampProgress(rawProgress),
  };
}

export function recordAssetLoaded(
  state: LoadingSessionState,
  key: string,
): LoadingSessionState {
  if (state.loadedKeys.includes(key)) {
    return state;
  }
  return {
    ...state,
    loadedKeys: [...state.loadedKeys, key],
  };
}

export function recordAssetFailed(
  state: LoadingSessionState,
  failure: FailedAssetRecord,
): LoadingSessionState {
  if (state.failedAssets.some((item) => item.key === failure.key)) {
    return state;
  }
  return {
    ...state,
    failedAssets: [...state.failedAssets, failure],
  };
}

/**
 * Resolves the batch when Phaser's loader finishes. If any essential asset
 * failed to load, transitions to 'error' instead of entering a broken game.
 */
export function finalizeLoadBatch(
  state: LoadingSessionState,
): LoadingSessionState {
  if (state.failedAssets.length > 0) {
    return {
      ...state,
      phase: 'error',
    };
  }
  return {
    ...state,
    phase: 'ready',
    progress: 1,
  };
}

export function advanceLoadingMessage(
  state: LoadingSessionState,
  messageCount: number = LOADING_FLAVOR_MESSAGES.length,
): LoadingSessionState {
  if (messageCount <= 1 || state.phase !== 'loading') {
    return state;
  }
  return {
    ...state,
    messageIndex: (state.messageIndex + 1) % messageCount,
  };
}

export function getLoadingMessageText(state: LoadingSessionState): string {
  if (state.phase === 'error') {
    const count = state.failedAssets.length;
    return count === 1
      ? '1 essential kitchen asset could not be loaded.'
      : `${count} essential kitchen assets could not be loaded.`;
  }
  if (state.phase === 'ready') {
    return 'Opening the doors...';
  }
  return (
    LOADING_FLAVOR_MESSAGES[state.messageIndex % LOADING_FLAVOR_MESSAGES.length] ??
    'Getting the kitchen ready...'
  );
}
