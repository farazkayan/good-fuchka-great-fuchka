import Phaser from 'phaser';
import type { CustomerDefinition } from '../customerTypes';
import {
  CANONICAL_PORTRAIT_HEIGHT,
  CANONICAL_PORTRAIT_WIDTH,
  MODULAR_LAYER_ORDER,
  type ModularAppearanceConfig,
  type ModularAssetEntry,
  type ModularExpressionId,
  type ModularLayerCategory,
} from './characterArtTypes';
import {
  computeAppearanceSignature,
  getModularComponentAsset,
  normalizeAppearanceConfig,
} from './componentCatalog';
import { recolorLayerPixelsInPlace } from './paletteRecolor';
import { PortraitLruCache, type PortraitCacheStats } from './ModularPortraitCache';

const DEFAULT_MAX_CACHED_PORTRAITS = 28;

/**
 * Resolves the fallback hand-illustrated texture key for original cast members
 * (or whenever a modular composite cannot be generated in a headless context).
 */
export function resolveLegacyPortraitTexture(
  customer: CustomerDefinition,
  expression: ModularExpressionId,
): string {
  switch (expression) {
    case 'happy':
    case 'excited':
    case 'surprised':
      return customer.visuals.happyTexture;
    case 'explaining':
    case 'impatient':
      return customer.visuals.explainingTexture;
    case 'disappointed':
    case 'neutral':
    default:
      return customer.visuals.neutralTexture;
  }
}

function getLayerIdForCategory(
  appearance: ModularAppearanceConfig,
  category: ModularLayerCategory,
  expression: ModularExpressionId,
): string {
  switch (category) {
    case 'hair_back':
      return appearance.hairBack;
    case 'body':
      return appearance.body;
    case 'outfit':
      return appearance.outfit;
    case 'head':
      return appearance.head;
    case 'facial_detail':
      return appearance.facialDetail;
    case 'brows':
      return appearance.brows;
    case 'expression':
      return expression;
    case 'facial_hair':
      return appearance.facialHair;
    case 'hair_front':
      return appearance.hairFront;
    case 'glasses':
      return appearance.glasses;
    case 'headwear':
      return appearance.headwear;
    case 'accessory':
      return appearance.accessory;
  }
}

/**
 * Computes the deterministic Phaser texture key for a modular character portrait.
 */
export function getModularPortraitTextureKey(
  appearance: ModularAppearanceConfig,
  expression: ModularExpressionId,
): string {
  return `mod_portrait_${computeAppearanceSignature(appearance)}_${expression}`;
}

/**
 * Runtime Canvas2D compositor + bounded LRU texture manager for modular characters.
 *
 * Combines preloaded 450x490 transparent PNG layers in strict z-order with
 * ink-preserving anti-aliased palette remapping, registers the finished composite
 * into Phaser's TextureManager, and evicts unpinned off-screen portraits cleanly.
 */
export class ModularPortraitRenderer {
  private readonly scene: Phaser.Scene;
  private readonly cache: PortraitLruCache;
  private scratchCanvas: HTMLCanvasElement | null = null;
  private scratchCtx: CanvasRenderingContext2D | null = null;

  public constructor(
    scene: Phaser.Scene,
    maxEntries = DEFAULT_MAX_CACHED_PORTRAITS,
  ) {
    this.scene = scene;
    this.cache = new PortraitLruCache(maxEntries);

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.dispose();
    });
    scene.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.dispose();
    });
  }

  public resolveTextureKey(
    customer: CustomerDefinition,
    expression: ModularExpressionId = 'neutral',
  ): string {
    const rawAppearance = customer.visuals.modularAppearance;
    if (!rawAppearance) {
      return resolveLegacyPortraitTexture(customer, expression);
    }

    const appearance = normalizeAppearanceConfig(rawAppearance);
    const textureKey = getModularPortraitTextureKey(appearance, expression);

    if (this.scene.textures.exists(textureKey)) {
      if (!this.cache.touch(textureKey)) {
        this.cache.insert(textureKey, (evicted) => this.removeTextureSafely(evicted));
      }
      return textureKey;
    }

    const created = this.compositePortrait(textureKey, appearance, expression);
    if (!created) {
      return resolveLegacyPortraitTexture(customer, expression);
    }

    this.cache.insert(textureKey, (evicted) => this.removeTextureSafely(evicted));
    return textureKey;
  }

  public setPinnedScope(scope: string, textureKeys: readonly string[]): void {
    this.cache.setPinnedScope(scope, textureKeys);
    this.cache.trim((evicted) => this.removeTextureSafely(evicted));
  }

  public clearPinnedScope(scope: string): void {
    this.cache.clearPinnedScope(scope);
    this.cache.trim((evicted) => this.removeTextureSafely(evicted));
  }

  public getStats(): PortraitCacheStats {
    return this.cache.getStats();
  }

  public dispose(): void {
    this.cache.clear((evicted) => this.removeTextureSafely(evicted));
    this.scratchCanvas = null;
    this.scratchCtx = null;
  }

  private removeTextureSafely(key: string): void {
    if (this.scene.textures && this.scene.textures.exists(key)) {
      this.scene.textures.remove(key);
    }
  }

  private ensureScratchSurface(): CanvasRenderingContext2D | null {
    if (typeof document === 'undefined') {
      return null;
    }
    if (!this.scratchCanvas) {
      this.scratchCanvas = document.createElement('canvas');
      this.scratchCanvas.width = CANONICAL_PORTRAIT_WIDTH;
      this.scratchCanvas.height = CANONICAL_PORTRAIT_HEIGHT;
      this.scratchCtx = this.scratchCanvas.getContext('2d', {
        willReadFrequently: true,
      });
    }
    return this.scratchCtx;
  }

  private getLoadedLayerSource(
    entry: ModularAssetEntry,
  ): CanvasImageSource | null {
    if (!this.scene.textures.exists(entry.assetKey)) {
      return null;
    }
    const texture = this.scene.textures.get(entry.assetKey);
    const source = texture?.getSourceImage();
    if (!source) {
      return null;
    }
    return source as CanvasImageSource;
  }

  private compositePortrait(
    textureKey: string,
    appearance: ModularAppearanceConfig,
    expression: ModularExpressionId,
  ): boolean {
    if (typeof document === 'undefined') {
      return false;
    }

    const scratchCtx = this.ensureScratchSurface();
    if (!scratchCtx || !this.scratchCanvas) {
      return false;
    }

    // Collect every active layer asset and confirm core layers are loaded
    const activeLayers: Array<{
      readonly entry: ModularAssetEntry;
      readonly source: CanvasImageSource;
    }> = [];

    for (const category of MODULAR_LAYER_ORDER) {
      const id = getLayerIdForCategory(appearance, category, expression);
      const entry = getModularComponentAsset(category, id);
      if (!entry) {
        continue;
      }
      const source = this.getLoadedLayerSource(entry);
      if (!source) {
        // Core layers (body, outfit, head, expression, hair_front) are required for an intact portrait
        if (
          category === 'body' ||
          category === 'outfit' ||
          category === 'head' ||
          category === 'expression' ||
          category === 'hair_front'
        ) {
          return false;
        }
        continue;
      }
      activeLayers.push({ entry, source });
    }

    if (activeLayers.length === 0) {
      return false;
    }

    const outCanvas = document.createElement('canvas');
    outCanvas.width = CANONICAL_PORTRAIT_WIDTH;
    outCanvas.height = CANONICAL_PORTRAIT_HEIGHT;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) {
      return false;
    }

    outCtx.clearRect(0, 0, CANONICAL_PORTRAIT_WIDTH, CANONICAL_PORTRAIT_HEIGHT);

    for (const { entry, source } of activeLayers) {
      if (entry.recolorMode === 'none') {
        outCtx.drawImage(
          source,
          0,
          0,
          CANONICAL_PORTRAIT_WIDTH,
          CANONICAL_PORTRAIT_HEIGHT,
        );
        continue;
      }

      scratchCtx.clearRect(
        0,
        0,
        CANONICAL_PORTRAIT_WIDTH,
        CANONICAL_PORTRAIT_HEIGHT,
      );
      scratchCtx.drawImage(
        source,
        0,
        0,
        CANONICAL_PORTRAIT_WIDTH,
        CANONICAL_PORTRAIT_HEIGHT,
      );

      const imageData = scratchCtx.getImageData(
        0,
        0,
        CANONICAL_PORTRAIT_WIDTH,
        CANONICAL_PORTRAIT_HEIGHT,
      );
      recolorLayerPixelsInPlace(imageData.data, entry.recolorMode, appearance);
      scratchCtx.putImageData(imageData, 0, 0);

      outCtx.drawImage(this.scratchCanvas, 0, 0);
    }

    this.scene.textures.addCanvas(textureKey, outCanvas);
    return true;
  }
}

const SCENE_RENDERERS = new WeakMap<Phaser.Scene, ModularPortraitRenderer>();

export function getModularPortraitRenderer(
  scene: Phaser.Scene,
): ModularPortraitRenderer {
  let renderer = SCENE_RENDERERS.get(scene);
  if (!renderer) {
    renderer = new ModularPortraitRenderer(scene);
    SCENE_RENDERERS.set(scene, renderer);
  }
  return renderer;
}

export function resolveCustomerPortraitTexture(
  scene: Phaser.Scene,
  customer: CustomerDefinition,
  expression: ModularExpressionId = 'neutral',
): string {
  return getModularPortraitRenderer(scene).resolveTextureKey(
    customer,
    expression,
  );
}

export function pinCustomerPortraitTextures(
  scene: Phaser.Scene,
  scope: string,
  textureKeys: readonly string[],
): void {
  getModularPortraitRenderer(scene).setPinnedScope(scope, textureKeys);
}

export function clearPinnedCustomerPortraitScope(
  scene: Phaser.Scene,
  scope: string,
): void {
  getModularPortraitRenderer(scene).clearPinnedScope(scope);
}
