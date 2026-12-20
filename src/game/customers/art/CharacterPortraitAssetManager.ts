import type Phaser from 'phaser';
import type { GameSeason } from '../../day/seasonCalendar';
import { isCanonicalFaceId } from '../canonicalRosterData';
import type { CustomerDefinition } from '../customerTypes';
import type { DialogueStage, OrderStatus } from '../../types';
import {
  NEUTRAL_PORTRAIT_PLACEHOLDER_KEY,
  getPortraitAssetUrl,
  getPortraitTextureKey,
  toSheetPortraitExpression,
  type SheetPortraitExpression,
  type UnifiedCustomerExpression,
} from './portraitTypes';

export const DEFAULT_PORTRAIT_WIDTH = 960;
export const DEFAULT_PORTRAIT_HEIGHT = 960;
/** Estimated uncompressed GPU RGBA bytes for one high-res 960x960 portrait (~3.69 MB). */
export const DEFAULT_PORTRAIT_GPU_BYTES =
  DEFAULT_PORTRAIT_WIDTH * DEFAULT_PORTRAIT_HEIGHT * 4;

export interface PortraitAssetManagerConfig {
  /** Base URL where `<FACE_ID>/<season>/<expression>.webp` files are hosted. */
  readonly baseUrl: string;
  /** Maximum number of cached portrait textures in Phaser's global TextureManager. */
  readonly maxEntries: number;
  /** Maximum estimated GPU RGBA memory budget in bytes. */
  readonly memoryBudgetBytes: number;
  /** Maximum simultaneous image network requests. */
  readonly maxConcurrentLoads: number;
  /** Default estimated GPU bytes per portrait when image dimensions are unavailable. */
  readonly defaultPortraitBytes: number;
}

export interface PortraitManagerDiagnostics {
  readonly cachedCount: number;
  readonly maxEntries: number;
  readonly estimatedMemoryBytes: number;
  readonly memoryBudgetBytes: number;
  readonly pinnedCount: number;
  readonly hits: number;
  readonly misses: number;
  readonly pendingRequests: number;
  readonly activeNetworkLoads: number;
  readonly queuedNetworkLoads: number;
  readonly failedLoads: number;
  readonly evictions: number;
  readonly averageLoadTimeMs: number;
}

export interface TextureStoreAdapter {
  exists(key: string): boolean;
  addImage(key: string, source: HTMLImageElement): void;
  remove(key: string): void;
}

export type ImageLoaderFn = (url: string) => Promise<{
  readonly source: HTMLImageElement;
  readonly width: number;
  readonly height: number;
}>;

interface CachedPortraitEntry {
  readonly key: string;
  readonly bytes: number;
}

/**
 * Pure TypeScript bounded LRU + memory-budget texture cache with pin protection.
 * Zero Phaser runtime dependency so all eviction, pin, and budget invariants
 * are directly testable in Node.js.
 */
export class BoundedPortraitTextureCache {
  private readonly maxEntries: number;
  private readonly memoryBudgetBytes: number;
  /** Map insertion order tracks LRU (first) -> MRU (last). */
  private readonly entries = new Map<string, CachedPortraitEntry>();
  private readonly pinScopes = new Map<string, Set<string>>();

  private estimatedMemoryBytes = 0;
  private hits = 0;
  private misses = 0;
  private evictions = 0;

  public constructor(maxEntries = 48, memoryBudgetBytes = 96 * 1024 * 1024) {
    this.maxEntries = Math.max(4, Math.floor(maxEntries));
    this.memoryBudgetBytes = Math.max(
      4 * DEFAULT_PORTRAIT_GPU_BYTES,
      Math.floor(memoryBudgetBytes),
    );
  }

  public get size(): number {
    return this.entries.size;
  }

  public get memoryBytes(): number {
    return this.estimatedMemoryBytes;
  }

  public get capacity(): number {
    return this.maxEntries;
  }

  public get budgetBytes(): number {
    return this.memoryBudgetBytes;
  }

  public has(key: string): boolean {
    return this.entries.has(key);
  }

  public touch(key: string): boolean {
    const entry = this.entries.get(key);
    if (!entry) {
      this.misses += 1;
      return false;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    this.hits += 1;
    return true;
  }

  public insert(
    key: string,
    bytes: number,
    onEvict?: (evictedKey: string) => void,
  ): string[] {
    const safeBytes = Math.max(1024, Math.floor(bytes));
    const existing = this.entries.get(key);
    if (existing) {
      this.estimatedMemoryBytes -= existing.bytes;
      this.entries.delete(key);
    }
    this.entries.set(key, { key, bytes: safeBytes });
    this.estimatedMemoryBytes += safeBytes;

    return this.evictIfNeeded(key, onEvict);
  }

  public remove(key: string): boolean {
    const existing = this.entries.get(key);
    if (!existing) {
      return false;
    }
    this.entries.delete(key);
    this.estimatedMemoryBytes = Math.max(
      0,
      this.estimatedMemoryBytes - existing.bytes,
    );
    return true;
  }

  public setPinnedScope(scope: string, keys: readonly string[]): void {
    if (keys.length === 0) {
      this.pinScopes.delete(scope);
      return;
    }
    this.pinScopes.set(scope, new Set(keys));
  }

  public clearPinnedScope(scope: string): void {
    this.pinScopes.delete(scope);
  }

  public isPinned(key: string): boolean {
    for (const pinnedSet of this.pinScopes.values()) {
      if (pinnedSet.has(key)) {
        return true;
      }
    }
    return false;
  }

  public trim(onEvict?: (evictedKey: string) => void): string[] {
    return this.evictIfNeeded(null, onEvict);
  }

  public clear(onEvict?: (evictedKey: string) => void): void {
    const allKeys = Array.from(this.entries.keys());
    this.entries.clear();
    this.pinScopes.clear();
    this.estimatedMemoryBytes = 0;
    for (const key of allKeys) {
      onEvict?.(key);
    }
  }

  public getStats(): {
    readonly cachedCount: number;
    readonly maxEntries: number;
    readonly estimatedMemoryBytes: number;
    readonly memoryBudgetBytes: number;
    readonly pinnedCount: number;
    readonly hits: number;
    readonly misses: number;
    readonly evictions: number;
  } {
    const uniquePinned = new Set<string>();
    for (const set of this.pinScopes.values()) {
      for (const k of set) {
        uniquePinned.add(k);
      }
    }
    return {
      cachedCount: this.entries.size,
      maxEntries: this.maxEntries,
      estimatedMemoryBytes: this.estimatedMemoryBytes,
      memoryBudgetBytes: this.memoryBudgetBytes,
      pinnedCount: uniquePinned.size,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
    };
  }

  private evictIfNeeded(
    protectKey: string | null,
    onEvict?: (evictedKey: string) => void,
  ): string[] {
    const evicted: string[] = [];
    if (
      this.entries.size <= this.maxEntries &&
      this.estimatedMemoryBytes <= this.memoryBudgetBytes
    ) {
      return evicted;
    }

    for (const [candidate, entry] of this.entries) {
      if (
        this.entries.size <= this.maxEntries &&
        this.estimatedMemoryBytes <= this.memoryBudgetBytes
      ) {
        break;
      }
      if (candidate === protectKey || this.isPinned(candidate)) {
        continue;
      }
      this.entries.delete(candidate);
      this.estimatedMemoryBytes = Math.max(
        0,
        this.estimatedMemoryBytes - entry.bytes,
      );
      this.evictions += 1;
      evicted.push(candidate);
      onEvict?.(candidate);
    }
    return evicted;
  }
}

function detectLowMemoryDevice(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const nav = navigator as Navigator & { readonly deviceMemory?: number };
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) {
    return true;
  }
  if (typeof window !== 'undefined' && window.innerWidth <= 820) {
    return true;
  }
  return false;
}

export function createDefaultPortraitManagerConfig(
  overrides?: Partial<PortraitAssetManagerConfig>,
): PortraitAssetManagerConfig {
  const lowMem = detectLowMemoryDevice();
  return {
    baseUrl: 'assets/characters/portraits',
    maxEntries: lowMem ? 24 : 48,
    memoryBudgetBytes: lowMem ? 80 * 1024 * 1024 : 160 * 1024 * 1024,
    maxConcurrentLoads: lowMem ? 3 : 4,
    defaultPortraitBytes: DEFAULT_PORTRAIT_GPU_BYTES,
    ...overrides,
  };
}

function defaultBrowserImageLoader(url: string): Promise<{
  readonly source: HTMLImageElement;
  readonly width: number;
  readonly height: number;
}> {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Browser Image API unavailable'));
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const width = img.naturalWidth || img.width || DEFAULT_PORTRAIT_WIDTH;
      const height = img.naturalHeight || img.height || DEFAULT_PORTRAIT_HEIGHT;
      resolve({ source: img, width, height });
    };
    img.onerror = () => {
      reject(new Error(`Failed to load portrait image: ${url}`));
    };
    img.src = url;
  });
}

interface QueuedLoadTask {
  readonly run: () => void;
}

/**
 * Smart lazy-loading & memory-aware character portrait manager for Phaser 4.
 *
 * - Attached per Phaser.Game instance so loaded textures are shared globally
 *   across all scenes (MainMenu, Restaurant, MyPad overlays, etc.).
 * - Deduplicates concurrent requests for the same (faceId, season, expression).
 * - Enforces controlled network concurrency so gameplay never stalls.
 * - Evicts least-recently-used unpinned textures when count or GPU memory budget is exceeded.
 * - Never evicts pinned active portraits.
 * - Gracefully handles missing/failed files and supports clean reload after eviction.
 */
export class CharacterPortraitAssetManager {
  private readonly config: PortraitAssetManagerConfig;
  private readonly textures: TextureStoreAdapter;
  private readonly imageLoader: ImageLoaderFn;
  private readonly cache: BoundedPortraitTextureCache;
  private readonly inFlight = new Map<string, Promise<string | null>>();
  private readonly failedKeys = new Set<string>();
  private readonly loadQueue: QueuedLoadTask[] = [];

  private activeLoads = 0;
  private failedLoadCount = 0;
  private completedLoadCount = 0;
  private totalLoadTimeMs = 0;
  private disposed = false;

  public constructor(
    textures: TextureStoreAdapter,
    config?: Partial<PortraitAssetManagerConfig>,
    imageLoader: ImageLoaderFn = defaultBrowserImageLoader,
  ) {
    this.config = createDefaultPortraitManagerConfig(config);
    this.textures = textures;
    this.imageLoader = imageLoader;
    this.cache = new BoundedPortraitTextureCache(
      this.config.maxEntries,
      this.config.memoryBudgetBytes,
    );
  }

  /**
   * Synchronously returns the loaded Phaser texture key if already in cache/TextureManager,
   * otherwise returns null (caller displays fallback and awaits `loadPortrait`).
   */
  public getLoadedTextureKey(
    faceId: string,
    season: GameSeason,
    expression: UnifiedCustomerExpression,
  ): string | null {
    const key = getPortraitTextureKey(faceId, season, expression);
    if (this.textures.exists(key)) {
      if (!this.cache.touch(key)) {
        this.cache.insert(key, this.config.defaultPortraitBytes, (evicted) =>
          this.removeTextureSafely(evicted),
        );
      }
      return key;
    }
    return null;
  }

  /**
   * Lazily loads a single portrait `(faceId, season, expression)` into Phaser's
   * global TextureManager. Deduplicates concurrent requests and respects
   * concurrency & memory limits. Returns the texture key on success, or null on failure.
   */
  public loadPortrait(
    faceId: string,
    season: GameSeason,
    expression: UnifiedCustomerExpression,
    options?: { readonly retryFailed?: boolean; readonly allowNonCanonicalForTests?: boolean },
  ): Promise<string | null> {
    if (this.disposed) {
      return Promise.resolve(null);
    }

    if (!options?.allowNonCanonicalForTests && !isCanonicalFaceId(faceId)) {
      this.failedLoadCount += 1;
      console.error(
        `[PortraitAssetManager] Refused to load non-canonical portrait ID "${faceId}" (${season}/${expression}).`,
      );
      return Promise.resolve(null);
    }

    const key = getPortraitTextureKey(faceId, season, expression);

    // 1. Fast path: already loaded in Phaser TextureManager
    if (this.textures.exists(key)) {
      if (!this.cache.touch(key)) {
        this.cache.insert(key, this.config.defaultPortraitBytes, (evicted) =>
          this.removeTextureSafely(evicted),
        );
      }
      return Promise.resolve(key);
    }

    // 2. Deduplicate concurrent in-flight request
    const existingPromise = this.inFlight.get(key);
    if (existingPromise) {
      return existingPromise;
    }

    // 3. Avoid hammering known-missing URLs unless caller explicitly requests a retry
    if (this.failedKeys.has(key) && !options?.retryFailed) {
      return Promise.resolve(null);
    }

    const url = getPortraitAssetUrl(this.config.baseUrl, faceId, season, expression);
    const loadPromise = new Promise<string | null>((resolve) => {
      const execute = (): void => {
        if (this.disposed) {
          this.inFlight.delete(key);
          resolve(null);
          return;
        }
        this.activeLoads += 1;
        const startMs =
          typeof performance !== 'undefined' ? performance.now() : Date.now();

        const finish = (resolvedKey: string | null): void => {
          this.activeLoads = Math.max(0, this.activeLoads - 1);
          this.inFlight.delete(key);
          this.pumpQueue();
          resolve(resolvedKey);
        };

        void this.imageLoader(url)
          .then(({ source, width, height }) => {
            if (this.disposed) {
              finish(null);
              return;
            }
            const elapsedMs = Math.max(
              0,
              (typeof performance !== 'undefined'
                ? performance.now()
                : Date.now()) - startMs,
            );
            this.completedLoadCount += 1;
            this.totalLoadTimeMs += elapsedMs;
            this.failedKeys.delete(key);

            if (!this.textures.exists(key)) {
              this.textures.addImage(key, source);
            }
            const gpuBytes = width * height * 4;
            this.cache.insert(key, gpuBytes, (evicted) =>
              this.removeTextureSafely(evicted),
            );
            finish(key);
          })
          .catch((err: unknown) => {
            this.failedLoadCount += 1;
            this.failedKeys.add(key);
            console.warn(
              `[PortraitAssetManager] Failed to load canonical portrait`,
              { faceId, season, expression, url, textureKey: key, error: String(err) },
            );
            finish(null);
          });
      };

      if (this.activeLoads < this.config.maxConcurrentLoads) {
        execute();
      } else {
        this.loadQueue.push({ run: execute });
      }
    });

    this.inFlight.set(key, loadPromise);
    return loadPromise;
  }

  /**
   * Predictive preloading for an active customer at the counter:
   * Preloads the core seasonal expressions likely needed during this visit
   * without touching any other season.
   */
  public preloadCustomerVisitExpressions(
    faceId: string,
    season: GameSeason,
    priorityExpression: UnifiedCustomerExpression = 'neutral',
  ): void {
    const primary = toSheetPortraitExpression(priorityExpression);
    const visitOrder: SheetPortraitExpression[] = [
      primary,
      'neutral',
      'happy',
      'confused',
      'impatient',
      'delighted',
      'disappointed',
    ];
    const seen = new Set<SheetPortraitExpression>();
    for (const expr of visitOrder) {
      if (seen.has(expr)) continue;
      seen.add(expr);
      void this.loadPortrait(faceId, season, expr);
    }
  }

  /**
   * Predictively preloads the next likely expression(s) given the current order lifecycle stage.
   */
  public preloadNextLikelyExpression(
    faceId: string,
    season: GameSeason,
    orderStatus: OrderStatus,
    dialogueStage?: DialogueStage,
  ): void {
    if (orderStatus === 'pending') {
      void this.loadPortrait(faceId, season, 'confused');
      void this.loadPortrait(faceId, season, 'happy');
      if (dialogueStage === 'clarified') {
        void this.loadPortrait(faceId, season, 'impatient');
      }
    } else if (orderStatus === 'accepted') {
      void this.loadPortrait(faceId, season, 'impatient');
      void this.loadPortrait(faceId, season, 'happy');
    } else if (orderStatus === 'ready_to_serve') {
      void this.loadPortrait(faceId, season, 'delighted');
      void this.loadPortrait(faceId, season, 'happy');
      void this.loadPortrait(faceId, season, 'disappointed');
      void this.loadPortrait(faceId, season, 'surprised');
    }
  }

  /**
   * Predictively preloads only the neutral seasonal portrait for a small list
   * of upcoming customers (e.g. next in queue or visible MyPad cards).
   */
  public preloadUpcomingCustomers(
    customers: readonly CustomerDefinition[],
    season: GameSeason,
    maxCount = 4,
  ): void {
    let queued = 0;
    for (const customer of customers) {
      if (queued >= maxCount) break;
      const faceId = customer.visuals.faceId;
      if (!faceId) continue;
      void this.loadPortrait(faceId, season, 'neutral');
      queued += 1;
    }
  }

  public setPinnedScope(scope: string, textureKeys: readonly string[]): void {
    this.cache.setPinnedScope(scope, textureKeys);
    this.cache.trim((evicted) => this.removeTextureSafely(evicted));
  }

  public clearPinnedScope(scope: string): void {
    this.cache.clearPinnedScope(scope);
    this.cache.trim((evicted) => this.removeTextureSafely(evicted));
  }

  public getDiagnostics(): PortraitManagerDiagnostics {
    const stats = this.cache.getStats();
    return {
      ...stats,
      pendingRequests: this.inFlight.size,
      activeNetworkLoads: this.activeLoads,
      queuedNetworkLoads: this.loadQueue.length,
      failedLoads: this.failedLoadCount,
      averageLoadTimeMs:
        this.completedLoadCount > 0
          ? Math.round((this.totalLoadTimeMs / this.completedLoadCount) * 100) /
            100
          : 0,
    };
  }

  public clearFailedCache(): void {
    this.failedKeys.clear();
  }

  public dispose(): void {
    this.disposed = true;
    this.loadQueue.length = 0;
    this.inFlight.clear();
    this.cache.clear((evicted) => this.removeTextureSafely(evicted));
  }

  private pumpQueue(): void {
    while (
      !this.disposed &&
      this.activeLoads < this.config.maxConcurrentLoads &&
      this.loadQueue.length > 0
    ) {
      const next = this.loadQueue.shift();
      next?.run();
    }
  }

  private removeTextureSafely(key: string): void {
    if (this.textures.exists(key)) {
      this.textures.remove(key);
    }
  }
}

// ============================================================================
// PHASER 4 GAME-SCOPED SINGLETON REGISTRY (SHARED ACROSS ALL SCENES)
// ============================================================================

const GAME_MANAGERS = new WeakMap<Phaser.Game, CharacterPortraitAssetManager>();

export function getCharacterPortraitAssetManager(
  sceneOrGame: Phaser.Scene | Phaser.Game,
): CharacterPortraitAssetManager {
  const game =
    'sys' in sceneOrGame ? sceneOrGame.sys.game : (sceneOrGame as Phaser.Game);
  let manager = GAME_MANAGERS.get(game);
  if (!manager) {
    const adapter: TextureStoreAdapter = {
      exists: (key) => Boolean(game.textures && game.textures.exists(key)),
      addImage: (key, source) => {
        if (game.textures && !game.textures.exists(key)) {
          game.textures.addImage(key, source);
        }
      },
      remove: (key) => {
        if (game.textures && game.textures.exists(key)) {
          game.textures.remove(key);
        }
      },
    };
    manager = new CharacterPortraitAssetManager(adapter);
    GAME_MANAGERS.set(game, manager);

    game.events.once('destroy', () => {
      manager?.dispose();
      GAME_MANAGERS.delete(game);
    });

    // Expose lightweight dev diagnostics hook without cluttering normal gameplay UI
    if (typeof window !== 'undefined') {
      const win = window as unknown as Record<string, unknown>;
      win.__GFGF_PORTRAIT_DIAGNOSTICS__ = () => manager!.getDiagnostics();
    }
  }
  return manager;
}

/**
 * Generates and caches a single neutral, clearly non-character silhouette loading
 * placeholder texture in Phaser's global TextureManager. Guarantees a customer sprite
 * or MyPad medallion never flashes an unrelated person's face while an async WebP loads.
 */
export function ensureNeutralPortraitPlaceholder(scene: Phaser.Scene): string {
  const key = NEUTRAL_PORTRAIT_PLACEHOLDER_KEY;
  if (scene.textures.exists(key)) {
    return key;
  }

  const size = 320;
  const canvasTex = scene.textures.createCanvas(key, size, size);
  if (!canvasTex) {
    return key;
  }

  const ctx = canvasTex.getContext();
  ctx.clearRect(0, 0, size, size);

  // Subtle warm parchment neutral silhouette (clearly a loading placeholder, never a character face)
  ctx.save();
  ctx.fillStyle = 'rgba(218, 198, 174, 0.55)';
  ctx.strokeStyle = 'rgba(77, 36, 39, 0.35)';
  ctx.lineWidth = 4;

  // Shoulders arc anchored cleanly at bottom edge
  ctx.beginPath();
  ctx.moveTo(46, size);
  ctx.quadraticCurveTo(54, 214, 160, 214);
  ctx.quadraticCurveTo(266, 214, 274, size);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Head silhouette
  ctx.beginPath();
  ctx.ellipse(160, 128, 52, 64, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  canvasTex.refresh();
  return key;
}
