/**
 * Bounded LRU texture cache with pin protection for runtime-composited
 * modular character portraits.
 *
 * Pure TypeScript (no Phaser runtime dependency) so memory bounds and
 * eviction invariants are directly unit-testable in Node.js.
 */

export interface PortraitCacheStats {
  readonly size: number;
  readonly maxEntries: number;
  readonly pinnedCount: number;
  readonly hits: number;
  readonly misses: number;
  readonly evictions: number;
}

export class PortraitLruCache {
  private readonly maxEntries: number;
  /** Insertion order tracks LRU -> MRU (oldest key first, newest key last). */
  private readonly keys = new Set<string>();
  /** Named pin scopes (e.g. 'counter_active', 'mypad_page') -> set of pinned texture keys. */
  private readonly pinScopes = new Map<string, Set<string>>();

  private hits = 0;
  private misses = 0;
  private evictions = 0;

  public constructor(maxEntries = 28) {
    this.maxEntries = Math.max(4, Math.floor(maxEntries));
  }

  public get size(): number {
    return this.keys.size;
  }

  public get capacity(): number {
    return this.maxEntries;
  }

  public has(key: string): boolean {
    return this.keys.has(key);
  }

  /** Marks an existing key as most-recently-used and records a cache hit. */
  public touch(key: string): boolean {
    if (!this.keys.has(key)) {
      this.misses += 1;
      return false;
    }
    this.keys.delete(key);
    this.keys.add(key);
    this.hits += 1;
    return true;
  }

  /**
   * Inserts or refreshes a texture key and evicts the oldest unpinned entries
   * whenever the cache exceeds `maxEntries`.
   *
   * Returns all evicted texture keys so the caller can free GPU textures.
   */
  public insert(key: string, onEvict?: (evictedKey: string) => void): string[] {
    if (this.keys.has(key)) {
      this.keys.delete(key);
    }
    this.keys.add(key);

    const evicted: string[] = [];
    if (this.keys.size > this.maxEntries) {
      for (const candidate of this.keys) {
        if (this.keys.size <= this.maxEntries) {
          break;
        }
        if (candidate === key || this.isPinned(candidate)) {
          continue;
        }
        this.keys.delete(candidate);
        this.evictions += 1;
        evicted.push(candidate);
        onEvict?.(candidate);
      }
    }
    return evicted;
  }

  public remove(key: string): boolean {
    return this.keys.delete(key);
  }

  /** Replaces the pinned keys associated with a named UI/scene scope. */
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

  /**
   * Manually trims unpinned entries down to `maxEntries` (useful right after
   * unpinning a MyPad page or closing an overlay).
   */
  public trim(onEvict?: (evictedKey: string) => void): string[] {
    const evicted: string[] = [];
    if (this.keys.size <= this.maxEntries) {
      return evicted;
    }
    for (const candidate of this.keys) {
      if (this.keys.size <= this.maxEntries) {
        break;
      }
      if (this.isPinned(candidate)) {
        continue;
      }
      this.keys.delete(candidate);
      this.evictions += 1;
      evicted.push(candidate);
      onEvict?.(candidate);
    }
    return evicted;
  }

  public clear(onEvict?: (evictedKey: string) => void): void {
    const all = Array.from(this.keys);
    this.keys.clear();
    this.pinScopes.clear();
    for (const key of all) {
      onEvict?.(key);
    }
  }

  public getStats(): PortraitCacheStats {
    const uniquePinned = new Set<string>();
    for (const set of this.pinScopes.values()) {
      for (const k of set) {
        uniquePinned.add(k);
      }
    }
    return {
      size: this.keys.size,
      maxEntries: this.maxEntries,
      pinnedCount: uniquePinned.size,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
    };
  }
}
